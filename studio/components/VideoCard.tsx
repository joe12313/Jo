"use client";

import { VIDEO_TEMPLATES } from "@/lib/templates";

export interface GeneratedVideo {
  id: string;
  url: string;
  aspectRatio: "16:9" | "9:16";
  template: string;
}

interface Props {
  video: GeneratedVideo;
  onPushToStreet: () => void;
}

export default function VideoCard({ video, onPushToStreet }: Props) {
  const tmpl = VIDEO_TEMPLATES.find((t) => t.id === video.template);

  function handleDownload() {
    const a = document.createElement("a");
    a.href = video.url;
    a.download = `property-video-${video.aspectRatio.replace(":", "x")}-${video.template}.mp4`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  const is916 = video.aspectRatio === "9:16";

  return (
    <div className="bg-zinc-900 rounded-xl border border-zinc-800 overflow-hidden">
      {/* Video player */}
      <div
        className={`relative bg-black flex items-center justify-center ${
          is916 ? "aspect-[9/16] max-h-[500px]" : "aspect-video"
        }`}
      >
        <video
          src={video.url}
          controls
          playsInline
          className="w-full h-full object-contain"
        />
      </div>

      {/* Info & actions */}
      <div className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <span className="text-sm font-medium">{tmpl?.emoji} {tmpl?.name}</span>
              <span className="text-xs bg-zinc-800 px-2 py-0.5 rounded-full text-zinc-300">
                {video.aspectRatio}
              </span>
            </div>
            <p className="text-xs text-zinc-500">
              {video.aspectRatio === "9:16" ? "Portrait · Instagram / TikTok" : "Landscape · YouTube / Rightmove"}
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleDownload}
            className="flex-1 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-medium transition-colors flex items-center justify-center gap-2"
          >
            ⬇ Download
          </button>
          <button
            onClick={onPushToStreet}
            className="flex-1 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium transition-colors flex items-center justify-center gap-2"
          >
            🏠 Push to Street
          </button>
        </div>
      </div>
    </div>
  );
}
