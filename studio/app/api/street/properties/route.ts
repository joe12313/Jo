import { NextResponse } from "next/server";

const STREET_BASE = process.env.STREET_API_BASE ?? "https://api.street.co.uk";
const STREET_TOKEN = process.env.STREET_API_TOKEN;

export async function GET() {
  try {
    const res = await fetch(`${STREET_BASE}/v1/properties?per_page=50`, {
      headers: {
        Authorization: `Bearer ${STREET_TOKEN}`,
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      const text = await res.text();
      return NextResponse.json(
        { error: "Street API error", detail: text },
        { status: res.status }
      );
    }

    const data = await res.json();
    return NextResponse.json(data);
  } catch (err) {
    console.error("Street properties error:", err);
    return NextResponse.json({ error: "Failed to fetch properties" }, { status: 500 });
  }
}
