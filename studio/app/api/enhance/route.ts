import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { fal } from "@fal-ai/client";

fal.config({ credentials: process.env.FAL_KEY });

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const { imageUrls } = await req.json();

    if (!imageUrls?.length) {
      return NextResponse.json({ error: "No image URLs" }, { status: 400 });
    }

    // Analyse the property images
    const analysisMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `You are a professional real estate photographer's assistant. Analyse these property photos and describe:
1. What rooms/spaces are shown
2. Key selling features (finishes, natural light, space, etc.)
3. The property's overall style and target market
4. Suggest 3 additional detail shot ideas that would enhance a property video (e.g. "close-up of marble kitchen worktops", "morning light through master bedroom window")

Be concise and property-marketing focused.`,
          },
          ...imageUrls.slice(0, 6).map((url: string) => ({
            type: "image_url" as const,
            image_url: { url, detail: "low" as const },
          })),
        ],
      },
    ];

    const analysis = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: analysisMessages,
      max_tokens: 800,
    });

    const analysisText = analysis.choices[0].message.content ?? "";

    // Extract detail shot suggestions and generate them
    const suggestionPrompt = `Based on this property analysis, write exactly 3 image generation prompts as a JSON object with key "prompts". Each prompt should describe a photorealistic property detail shot suitable for a luxury real estate video. Be specific about the room, lighting, and style.

${analysisText}

Return ONLY: {"prompts": ["prompt 1", "prompt 2", "prompt 3"]}`;

    const suggestionResp = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{ role: "user", content: suggestionPrompt }],
      max_tokens: 400,
      response_format: { type: "json_object" },
    });

    let detailPrompts: string[] = [];
    try {
      const parsed = JSON.parse(
        suggestionResp.choices[0].message.content ?? "{}"
      );
      detailPrompts = Array.isArray(parsed.prompts) ? parsed.prompts : [];
    } catch {
      /* use fallback below */
    }

    if (!detailPrompts.length) {
      detailPrompts = [
        "Photorealistic close-up of premium kitchen worktops with natural light streaming in, high-end real estate interior photography",
        "Photorealistic bright living room with floor-to-ceiling windows, luxury furnishings, golden hour light",
        "Photorealistic master bedroom with crisp white linen, morning light, aspirational lifestyle real estate",
      ];
    }

    // Generate portrait detail shots with gpt-image-1 (returns base64)
    const generatedImages = await Promise.allSettled(
      detailPrompts.slice(0, 3).map((prompt) =>
        openai.images.generate({
          model: "gpt-image-2",
          prompt: `${prompt}. Photorealistic, professional real estate photography, no text, no watermarks, no people.`,
          size: "1024x1536",
          quality: "high",
          n: 1,
        })
      )
    );

    // gpt-image-1 returns b64_json — upload each to FAL storage for a CDN URL
    const uploadJobs = generatedImages
      .filter((r) => r.status === "fulfilled")
      .flatMap((r) => (r as PromiseFulfilledResult<OpenAI.Images.ImagesResponse>).value.data)
      .map(async (img) => {
        const b64 = img?.b64_json;
        if (!b64) return null;
        const buffer = Buffer.from(b64, "base64");
        const blob = new Blob([buffer], { type: "image/png" });
        const file = new File([blob], "detail.png", { type: "image/png" });
        return fal.storage.upload(file);
      });

    const detailShots = (await Promise.all(uploadJobs)).filter(
      (u): u is string => !!u
    );

    return NextResponse.json({
      analysis: analysisText,
      detailShots,
    });
  } catch (err) {
    console.error("Enhance error:", err);
    return NextResponse.json({ error: "Enhancement failed" }, { status: 500 });
  }
}
