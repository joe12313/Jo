import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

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
    const suggestionPrompt = `Based on this property analysis, extract exactly 3 detail shot descriptions as a JSON array of strings. Each should be a DALL-E prompt for a photorealistic 9:16 portrait format property detail image:

${analysisText}

Return ONLY a JSON array like: ["prompt 1", "prompt 2", "prompt 3"]`;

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
      detailPrompts = Array.isArray(parsed)
        ? parsed
        : (Object.values(parsed)[0] as string[]);
    } catch {
      detailPrompts = [
        "Photorealistic close-up detail shot of premium kitchen finishes, natural light, interior architecture photography, 9:16 portrait format",
        "Photorealistic living room interior with beautiful natural lighting, premium property, lifestyle photography, 9:16 portrait format",
        "Photorealistic bedroom with soft morning light, luxury interior design, real estate photography, 9:16 portrait format",
      ];
    }

    // Generate 9:16 detail shots with DALL-E 3
    const generatedImages = await Promise.allSettled(
      detailPrompts.slice(0, 3).map((prompt) =>
        openai.images.generate({
          model: "dall-e-3",
          prompt: `${prompt} -- photorealistic, professional real estate photography, high quality, no text or watermarks`,
          size: "1024x1792",
          quality: "standard",
          n: 1,
        })
      )
    );

    const detailShots = generatedImages
      .filter((r) => r.status === "fulfilled")
      .flatMap((r) => (r as PromiseFulfilledResult<OpenAI.Images.ImagesResponse>).value.data)
      .map((img) => img?.url)
      .filter((u): u is string => !!u);

    return NextResponse.json({
      analysis: analysisText,
      detailShots,
    });
  } catch (err) {
    console.error("Enhance error:", err);
    return NextResponse.json({ error: "Enhancement failed" }, { status: 500 });
  }
}
