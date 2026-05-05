import { NextRequest, NextResponse } from "next/server";

const STREET_BASE = process.env.STREET_API_BASE ?? "https://api.street.co.uk";
const STREET_TOKEN = process.env.STREET_API_TOKEN;

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { propertyId, videoUrl, title, description } = await req.json();

    if (!propertyId || !videoUrl) {
      return NextResponse.json(
        { error: "propertyId and videoUrl are required" },
        { status: 400 }
      );
    }

    // Fetch the video to re-upload to Street
    const videoRes = await fetch(videoUrl);
    if (!videoRes.ok) {
      return NextResponse.json({ error: "Could not fetch video" }, { status: 400 });
    }

    const videoBlob = await videoRes.blob();
    const formData = new FormData();
    formData.append("file", videoBlob, "property-video.mp4");
    formData.append("type", "video");
    if (title) formData.append("title", title);
    if (description) formData.append("description", description);

    // Upload as media to the property
    const uploadRes = await fetch(
      `${STREET_BASE}/v1/properties/${propertyId}/media`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${STREET_TOKEN}`,
          Accept: "application/json",
        },
        body: formData,
      }
    );

    const responseText = await uploadRes.text();
    let responseData: unknown;
    try {
      responseData = JSON.parse(responseText);
    } catch {
      responseData = { raw: responseText };
    }

    if (!uploadRes.ok) {
      return NextResponse.json(
        { error: "Street upload failed", detail: responseData },
        { status: uploadRes.status }
      );
    }

    return NextResponse.json({ success: true, data: responseData });
  } catch (err) {
    console.error("Street upload error:", err);
    return NextResponse.json({ error: "Upload to Street failed" }, { status: 500 });
  }
}
