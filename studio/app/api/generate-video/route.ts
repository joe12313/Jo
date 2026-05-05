import { NextRequest, NextResponse } from "next/server";
import { fal } from "@fal-ai/client";
import { VIDEO_TEMPLATES } from "@/lib/templates";

fal.config({ credentials: process.env.FAL_KEY });

export const maxDuration = 300;

interface VideoInput {
  image_url: string;
  end_image_url?: string;
  prompt: string;
  aspect_ratio: string;
  duration: number;
  resolution: string;
}

export async function POST(req: NextRequest) {
  try {
    const { imageUrls, template, aspectRatio, duration } = await req.json();

    if (!imageUrls?.length) {
      return NextResponse.json({ error: "No image URLs" }, { status: 400 });
    }

    const tmpl = VIDEO_TEMPLATES.find((t) => t.id === template) ?? VIDEO_TEMPLATES[0];

    const input: VideoInput = {
      image_url: imageUrls[0],
      prompt: tmpl.prompt,
      aspect_ratio: aspectRatio ?? "16:9",
      duration: Math.min(Math.max(duration ?? tmpl.duration, 4), 15),
      resolution: "720p",
    };

    // Use last image as end frame if we have multiple
    if (imageUrls.length > 1) {
      input.end_image_url = imageUrls[imageUrls.length - 1];
    }

    const result = await fal.subscribe("bytedance/seedance-2.0/image-to-video", {
      input,
      logs: true,
    });

    // FAL result shape: { video: { url: string } } or { video_url: string }
    const data = result.data as Record<string, unknown>;
    const videoUrl =
      (data?.video as { url?: string })?.url ??
      (data?.video_url as string) ??
      null;

    if (!videoUrl) {
      return NextResponse.json({ error: "No video returned" }, { status: 500 });
    }

    return NextResponse.json({ videoUrl });
  } catch (err) {
    console.error("Video generation error:", err);
    return NextResponse.json(
      { error: "Video generation failed", detail: String(err) },
      { status: 500 }
    );
  }
}
