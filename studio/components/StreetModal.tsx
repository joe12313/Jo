"use client";

import { useEffect, useState } from "react";
import { GeneratedVideo } from "./VideoCard";

interface Property {
  id: string | number;
  address?: { full?: string; line1?: string };
  display_address?: string;
  reference?: string;
}

interface Props {
  video: GeneratedVideo;
  onClose: () => void;
}

export default function StreetModal({ video, onClose }: Props) {
  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedProperty, setSelectedProperty] = useState<string>("");
  const [title, setTitle] = useState("Property Video Tour");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    fetch("/api/street/properties")
      .then((r) => r.json())
      .then((data) => {
        const list: Property[] = data?.data ?? data?.properties ?? data ?? [];
        setProperties(Array.isArray(list) ? list : []);
      })
      .catch(() => setProperties([]))
      .finally(() => setFetching(false));
  }, []);

  function getPropertyLabel(p: Property) {
    return (
      p.display_address ??
      p.address?.full ??
      p.address?.line1 ??
      `Property ${p.id}`
    );
  }

  async function handleUpload() {
    if (!selectedProperty) return;
    setLoading(true);
    setStatus("idle");
    try {
      const res = await fetch("/api/street/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId: selectedProperty,
          videoUrl: video.url,
          title,
          description,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.detail ? JSON.stringify(data.detail) : data?.error ?? "Upload failed");
        setStatus("error");
      } else {
        setStatus("success");
      }
    } catch {
      setErrorMsg("Network error");
      setStatus("error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-md shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-zinc-800">
          <div>
            <h2 className="font-semibold text-lg">Push to Street CRM</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Attach this video to a property listing
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center text-zinc-400 transition-colors"
          >
            ×
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Video badge */}
          <div className="flex items-center gap-3 bg-zinc-800 rounded-xl p-3">
            <div className="w-10 h-10 bg-blue-500/20 rounded-lg flex items-center justify-center text-blue-400 text-lg">
              🎬
            </div>
            <div>
              <div className="text-sm font-medium">{video.aspectRatio} Video</div>
              <div className="text-xs text-zinc-400 capitalize">{video.template} template</div>
            </div>
          </div>

          {/* Property selector */}
          <div>
            <label className="text-sm font-medium mb-1.5 block text-zinc-300">
              Property
            </label>
            {fetching ? (
              <div className="bg-zinc-800 rounded-lg px-4 py-3 text-sm text-zinc-400 animate-pulse">
                Loading properties…
              </div>
            ) : properties.length > 0 ? (
              <select
                value={selectedProperty}
                onChange={(e) => setSelectedProperty(e.target.value)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                <option value="">Select a property…</option>
                {properties.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {getPropertyLabel(p)}
                  </option>
                ))}
              </select>
            ) : (
              <div className="bg-zinc-800 rounded-lg px-4 py-3 text-sm text-zinc-400">
                No properties found — check your Street API credentials
              </div>
            )}
          </div>

          {/* Title */}
          <div>
            <label className="text-sm font-medium mb-1.5 block text-zinc-300">
              Video Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
              placeholder="Property Video Tour"
            />
          </div>

          {/* Description */}
          <div>
            <label className="text-sm font-medium mb-1.5 block text-zinc-300">
              Description <span className="text-zinc-500">(optional)</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500 resize-none"
              placeholder="AI-generated property video tour…"
            />
          </div>

          {/* Status messages */}
          {status === "success" && (
            <div className="bg-green-500/10 border border-green-500/30 text-green-400 rounded-lg px-4 py-3 text-sm">
              ✓ Video uploaded to Street CRM successfully! It will appear on Rightmove shortly.
            </div>
          )}
          {status === "error" && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 rounded-lg px-4 py-3 text-sm">
              ✗ {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 p-5 pt-0">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleUpload}
            disabled={loading || !selectedProperty || status === "success"}
            className="flex-1 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-medium transition-colors flex items-center justify-center gap-2"
          >
            {loading ? (
              <><span className="animate-spin inline-block">⟳</span> Uploading…</>
            ) : status === "success" ? (
              "✓ Done"
            ) : (
              "Upload to Rightmove →"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
