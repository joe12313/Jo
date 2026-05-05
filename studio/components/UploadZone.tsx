"use client";

import { useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { cn } from "@/lib/utils";

interface Props {
  onImagesAdded: (files: File[]) => void;
  onVideoAdded: (file: File) => void;
  hasImages: boolean;
}

export default function UploadZone({ onImagesAdded, onVideoAdded, hasImages }: Props) {
  const onDropImages = useCallback(
    (accepted: File[]) => {
      const images = accepted.filter((f) => f.type.startsWith("image/"));
      const videos = accepted.filter((f) => f.type.startsWith("video/"));
      if (images.length) onImagesAdded(images);
      if (videos.length) onVideoAdded(videos[0]);
    },
    [onImagesAdded, onVideoAdded]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: onDropImages,
    accept: {
      "image/*": [".jpg", ".jpeg", ".png", ".webp", ".heic"],
      "video/*": [".mp4", ".mov", ".avi"],
    },
    multiple: true,
  });

  return (
    <div
      {...getRootProps()}
      className={cn(
        "border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-200",
        isDragActive
          ? "border-blue-500 bg-blue-500/5 scale-[1.01]"
          : "border-zinc-700 hover:border-zinc-500 bg-zinc-900/50 hover:bg-zinc-900"
      )}
    >
      <input {...getInputProps()} />
      <div className="flex flex-col items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-zinc-800 flex items-center justify-center text-3xl">
          {isDragActive ? "📂" : "🏠"}
        </div>
        <div>
          <p className="text-lg font-semibold text-white mb-1">
            {isDragActive ? "Drop your photos here" : hasImages ? "Add more photos" : "Drop property photos here"}
          </p>
          <p className="text-sm text-zinc-400">
            JPG, PNG, WEBP or HEIC — drop a reference video too (optional)
          </p>
        </div>
        <button
          type="button"
          className="px-5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-medium text-zinc-200 transition-colors"
        >
          Browse files
        </button>
      </div>
    </div>
  );
}
