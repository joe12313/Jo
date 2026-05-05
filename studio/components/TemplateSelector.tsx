"use client";

import { VIDEO_TEMPLATES } from "@/lib/templates";
import { cn } from "@/lib/utils";

interface Props {
  selected: string;
  onSelect: (id: string) => void;
}

export default function TemplateSelector({ selected, onSelect }: Props) {
  return (
    <div className="bg-zinc-900 rounded-xl border border-zinc-800 p-6">
      <h3 className="font-semibold mb-1">Video Template</h3>
      <p className="text-sm text-zinc-400 mb-4">
        Choose a style for your property video
      </p>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {VIDEO_TEMPLATES.map((tmpl) => (
          <button
            key={tmpl.id}
            onClick={() => onSelect(tmpl.id)}
            className={cn(
              "text-left p-4 rounded-xl border transition-all",
              selected === tmpl.id
                ? "border-blue-500 bg-blue-500/10"
                : "border-zinc-700 hover:border-zinc-500 bg-zinc-800/50"
            )}
          >
            <div className="text-2xl mb-2">{tmpl.emoji}</div>
            <div className="font-medium text-sm mb-1">{tmpl.name}</div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              {tmpl.description}
            </div>
            <div className="mt-2 text-xs text-zinc-500">
              Default {tmpl.duration}s
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
