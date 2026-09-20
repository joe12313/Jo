import type { Config } from "../config.js";
import { require as requireKeys } from "../config.js";
import { withRetry } from "../util.js";

/**
 * Thin eBay REST client: OAuth2 token handling + JSON requests with readable
 * errors. Sell APIs: https://developer.ebay.com/api-docs/sell/static/gs_ebay-rest-selling-apis.html
 */

const HOSTS = {
  production: { api: "https://api.ebay.com", auth: "https://api.ebay.com/identity/v1/oauth2/token" },
  sandbox: { api: "https://api.sandbox.ebay.com", auth: "https://api.sandbox.ebay.com/identity/v1/oauth2/token" },
};

export const SCOPES = {
  app: "https://api.ebay.com/oauth/api_scope",
  user: [
    "https://api.ebay.com/oauth/api_scope",
    "https://api.ebay.com/oauth/api_scope/sell.inventory",
    "https://api.ebay.com/oauth/api_scope/sell.account",
  ].join(" "),
};

export interface EbayError {
  errorId?: number;
  message?: string;
  longMessage?: string;
  parameters?: Array<{ name: string; value: string }>;
}

export class EbayApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly errors: EbayError[],
    context: string,
  ) {
    super(
      `${context} -> HTTP ${status}: ` +
        (errors.map((e) => `[${e.errorId}] ${e.longMessage ?? e.message}`).join("; ") || "no details"),
    );
  }
  has(errorId: number): boolean {
    return this.errors.some((e) => e.errorId === errorId);
  }
  param(name: string): string | undefined {
    return this.errors.flatMap((e) => e.parameters ?? []).find((p) => p.name === name)?.value;
  }
}

interface Token {
  value: string;
  expiresAt: number;
}

export class EbayClient {
  readonly base: string;
  private readonly authUrl: string;
  private userToken?: Token;
  private appToken?: Token;

  constructor(
    private readonly cfg: Config,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    requireKeys(cfg, "eBay API", ["EBAY_CLIENT_ID", "EBAY_CLIENT_SECRET"]);
    const hosts = HOSTS[cfg.EBAY_ENV];
    this.base = hosts.api;
    this.authUrl = hosts.auth;
  }

  // --- auth ---------------------------------------------------------------

  private basicAuth(): string {
    return "Basic " + Buffer.from(`${this.cfg.EBAY_CLIENT_ID}:${this.cfg.EBAY_CLIENT_SECRET}`).toString("base64");
  }

  private async fetchToken(body: URLSearchParams): Promise<Token> {
    const res = await this.fetchImpl(this.authUrl, {
      method: "POST",
      headers: { Authorization: this.basicAuth(), "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const json = (await res.json()) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
    if (!res.ok || !json.access_token) {
      throw new Error(`eBay OAuth failed (${res.status}): ${json.error ?? ""} ${json.error_description ?? ""}`.trim());
    }
    return { value: json.access_token, expiresAt: Date.now() + ((json.expires_in ?? 7200) - 60) * 1000 };
  }

  /** User token (acts as the seller). Needs EBAY_REFRESH_TOKEN from the consent flow — see README. */
  async userAccessToken(): Promise<string> {
    if (this.userToken && this.userToken.expiresAt > Date.now()) return this.userToken.value;
    requireKeys(this.cfg, "eBay seller access", ["EBAY_REFRESH_TOKEN"]);
    this.userToken = await this.fetchToken(
      new URLSearchParams({ grant_type: "refresh_token", refresh_token: this.cfg.EBAY_REFRESH_TOKEN!, scope: SCOPES.user }),
    );
    return this.userToken.value;
  }

  /** Application token (no seller context) — enough for the Taxonomy API. */
  async appAccessToken(): Promise<string> {
    if (this.appToken && this.appToken.expiresAt > Date.now()) return this.appToken.value;
    this.appToken = await this.fetchToken(new URLSearchParams({ grant_type: "client_credentials", scope: SCOPES.app }));
    return this.appToken.value;
  }

  // --- requests -----------------------------------------------------------

  async request<T>(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    { body, auth = "user", query }: { body?: unknown; auth?: "user" | "app"; query?: Record<string, string | undefined> } = {},
  ): Promise<{ data: T; headers: Headers; status: number }> {
    const url = new URL(path, this.base);
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, v);
    const token = auth === "app" ? await this.appAccessToken() : await this.userAccessToken();

    return withRetry(
      async () => {
        const res = await this.fetchImpl(url, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
            "Content-Type": "application/json",
            "Content-Language": this.cfg.EBAY_CONTENT_LANGUAGE,
            "X-EBAY-C-MARKETPLACE-ID": this.cfg.EBAY_MARKETPLACE_ID,
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        const text = await res.text();
        const data = text ? (JSON.parse(text) as T & { errors?: EbayError[] }) : ({} as T & { errors?: EbayError[] });
        if (!res.ok) throw new EbayApiError(res.status, data.errors ?? [], `${method} ${url.pathname}`);
        return { data, headers: res.headers, status: res.status };
      },
      {
        label: `${method} ${url.pathname}`,
        attempts: 3,
        // Only retry network errors, server-side failures and rate limits — never a 4xx.
        shouldRetry: (err) => !(err instanceof EbayApiError) || err.status >= 500 || err.status === 429,
      },
    );
  }
}
