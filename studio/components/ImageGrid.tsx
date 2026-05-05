"use client";

import Image from "next/image";

export interface UploadedImage {
  id: string;
  file: File;
  preview: string;
  falUrl?: string;
  isAIGenerated?: boolean;
}

interface Props {
  images: UploadedImage[];
  onRemove: (id: string) => void;
  selectable?: boolean;
  selected?: Set<string>;
  onToggleSelect?: (id: string) => void;
}

export default function ImageGrid({
  images,
  onRemove,
  selectable,
  selected,
  onToggleSelect,
}: Props) {
  if (!images.length) return null;

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm text-zinc-400">
          {images.length} image{images.length !== 1 ? "s" : ""}
          {images.filter((i) => i.isAIGenerated).length > 0 &&
            ` (${images.filter((i) => i.isAIGenerated).length} AI-generated)`}
        </p>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
        {images.map((img) => {
          const isSelected = selected?.has(img.id) ?? false;
          return (
            <div
              key={img.id}
              className="relative group aspect-square rounded-xl overflow-hidden bg-zinc-800 cursor-pointer"
              onClick={() => selectable && onToggleSelect?.(img.id)}
            >
              <Image
                src={img.preview}
                alt="property"
                fill
                className="object-cover"
                unoptimized
              />
              {img.isAIGenerated && (
                <div className="absolute top-1.5 left-1.5 bg-blue-500 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded-md">
                  AI
                </div>
              )}
              {selectable && (
                <div
                  className={`absolute inset-0 transition-all ${
                    isSelected
                      ? "ring-2 ring-blue-500 bg-blue-500/20"
                      : "bg-transparent"
                  }`}
                >
                  {isSelected && (
                    <div className="absolute top-1.5 right-1.5 w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center">
                      <span className="text-white text-xs">✓</span>
                    </div>
                  )}
                </div>
              )}
              {!selectable && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(img.id);
                  }}
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500"
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
