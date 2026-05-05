"use client";

import { useState } from "react";
import UploadZone from "@/components/UploadZone";
import ImageGrid, { UploadedImage } from "@/components/ImageGrid";
import TemplateSelector from "@/components/TemplateSelector";
import VideoCard, { GeneratedVideo } from "@/components/VideoCard";
import StreetModal from "@/components/StreetModal";
import { VIDEO_TEMPLATES } from "@/lib/templates";

type Step = "upload" | "enhance" | "configure" | "results";

const STEPS: { id: Step; label: string }[] = [
  { id: "upload", label: "Upload" },
  { id: "enhance", label: "AI Enhance" },
  { id: "configure", label: "Configure" },
  { id: "results", label: "Results" },
];

export default function Home() {
  const [step, setStep] = useState<Step>("upload");
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [referenceVideo, setReferenceVideo] = useState<File | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState("cinematic");
  const [aspectRatios, setAspectRatios] = useState<Set<string>>(
    new Set(["16:9", "9:16"])
  );
  const [duration, setDuration] = useState(8);
  const [generatedVideos, setGeneratedVideos] = useState<GeneratedVideo[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState("");
  const [analysis, setAnalysis] = useState("");
  const [streetVideo, setStreetVideo] = useState<GeneratedVideo | null>(null);

  function addImages(files: File[]) {
    const newImgs: UploadedImage[] = files.map((f) => ({
      id: `${f.name}-${Date.now()}-${Math.random()}`,
      file: f,
      preview: URL.createObjectURL(f),
    }));
    setImages((prev) => [...prev, ...newImgs]);
  }

  async function uploadToFal(files: File[]): Promise<string[]> {
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    const res = await fetch("/api/upload", { method: "POST", body: fd });
    if (!res.ok) throw new Error("Upload failed");
    const { urls } = await res.json();
    return urls as string[];
  }

  async function handleEnhance() {
    setIsLoading(true);
    try {
      setLoadingMsg("Uploading photos…");
      const needsUpload = images.filter((i) => !i.falUrl);
      let currentImages = [...images];

      if (needsUpload.length > 0) {
        const urls = await uploadToFal(needsUpload.map((i) => i.file));
        currentImages = images.map((img) => {
          const idx = needsUpload.findIndex((n) => n.id === img.id);
          return idx >= 0 ? { ...img, falUrl: urls[idx] } : img;
        });
        setImages(currentImages);
      }

      setLoadingMsg("Analysing property with GPT-4o…");
      const res = await fetch("/api/enhance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrls: currentImages.map((i) => i.falUrl) }),
      });

      if (!res.ok) throw new Error("Enhancement failed");
      const { detailShots, analysis: a } = await res.json();

      setAnalysis(a ?? "");

      const aiImgs: UploadedImage[] = (detailShots as string[]).map(
        (url, i) => ({
          id: `ai-${i}-${Date.now()}`,
          file: new File([], `ai-detail-${i}.jpg`, { type: "image/jpeg" }),
          preview: url,
          falUrl: url,
          isAIGenerated: true,
        })
      );

      setImages([...currentImages, ...aiImgs]);
      setStep("configure");
    } catch (err) {
      console.error(err);
      alert("Enhancement failed — check console for details.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGenerate() {
    setIsLoading(true);
    const videos: GeneratedVideo[] = [];

    try {
      // Ensure all images have FAL URLs
      setLoadingMsg("Uploading images…");
      const needsUpload = images.filter((i) => !i.falUrl);
      let currentImages = [...images];

      if (needsUpload.length > 0) {
        const urls = await uploadToFal(needsUpload.map((i) => i.file));
        currentImages = images.map((img) => {
          const idx = needsUpload.findIndex((n) => n.id === img.id);
          return idx >= 0 ? { ...img, falUrl: urls[idx] } : img;
        });
        setImages(currentImages);
      }

      const imageUrls = currentImages
        .map((i) => i.falUrl)
        .filter(Boolean) as string[];

      const ratios = Array.from(aspectRatios);
      for (let i = 0; i < ratios.length; i++) {
        const ratio = ratios[i];
        setLoadingMsg(
          `Generating ${ratio} video${ratios.length > 1 ? ` (${i + 1}/${ratios.length})` : ""}… This takes ~2 min`
        );

        const res = await fetch("/api/generate-video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageUrls,
            template: selectedTemplate,
            aspectRatio: ratio,
            duration,
          }),
        });

        if (res.ok) {
          const { videoUrl } = await res.json();
          if (videoUrl) {
            videos.push({
              id: `${ratio}-${Date.now()}`,
              url: videoUrl,
              aspectRatio: ratio as "16:9" | "9:16",
              template: selectedTemplate,
            });
          }
        } else {
          console.error("Video generation failed for", ratio);
        }
      }

      setGeneratedVideos(videos);
      setStep("results");
    } catch (err) {
      console.error(err);
      alert("Video generation failed — check console for details.");
    } finally {
      setIsLoading(false);
    }
  }

  function reset() {
    setStep("upload");
    setImages([]);
    setReferenceVideo(null);
    setGeneratedVideos([]);
    setAnalysis("");
    setSelectedTemplate("cinematic");
    setAspectRatios(new Set(["16:9", "9:16"]));
    setDuration(8);
  }

  const tmpl = VIDEO_TEMPLATES.find((t) => t.id === selectedTemplate);

  return (
    <div className="min-h-screen bg-zinc-950">
      {/* Header */}
      <header className="border-b border-zinc-800 px-6 py-4 flex items-center justify-between sticky top-0 bg-zinc-950/90 backdrop-blur-sm z-40">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-sm font-bold">
            P
          </div>
          <span className="font-semibold tracking-tight">Property Video Studio</span>
        </div>
        <div className="text-xs text-zinc-500">Powered by Seedance 2.0</div>
      </header>

      {/* Step bar */}
      <div className="border-b border-zinc-800 bg-zinc-900/50 px-6 py-3">
        <div className="flex items-center gap-1 max-w-xl">
          {STEPS.map((s, i) => {
            const stepIdx = STEPS.findIndex((x) => x.id === step);
            const isDone = i < stepIdx;
            const isCurrent = s.id === step;
            return (
              <div key={s.id} className="flex items-center">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold ${
                      isDone
                        ? "bg-blue-600 text-white"
                        : isCurrent
                        ? "bg-blue-500/20 text-blue-400 ring-1 ring-blue-500"
                        : "bg-zinc-800 text-zinc-500"
                    }`}
                  >
                    {isDone ? "✓" : i + 1}
                  </div>
                  <span
                    className={`text-sm ${
                      isCurrent ? "text-white font-medium" : isDone ? "text-zinc-400" : "text-zinc-600"
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
                {i < STEPS.length - 1 && (
                  <div className="w-8 h-px bg-zinc-700 mx-3" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Loading overlay */}
      {isLoading && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center gap-4">
          <div className="w-12 h-12 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-white font-medium">{loadingMsg}</p>
          <p className="text-zinc-400 text-sm">Please keep this tab open</p>
        </div>
      )}

      {/* Content */}
      <main className="max-w-5xl mx-auto px-6 py-8 space-y-6">
        {/* STEP: UPLOAD */}
        {step === "upload" && (
          <>
            <div>
              <h2 className="text-xl font-semibold mb-1">Upload Property Photos</h2>
              <p className="text-zinc-400 text-sm">
                Add photos of the property — the more the better. Optionally drop a reference video for style guidance.
              </p>
            </div>
            <UploadZone
              onImagesAdded={addImages}
              onVideoAdded={setReferenceVideo}
              hasImages={images.length > 0}
            />
            {referenceVideo && (
              <div className="flex items-center gap-3 bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3">
                <span className="text-blue-400">🎬</span>
                <span className="text-sm text-zinc-300">Reference video: {referenceVideo.name}</span>
                <button
                  onClick={() => setReferenceVideo(null)}
                  className="ml-auto text-zinc-500 hover:text-red-400 text-sm"
                >
                  Remove
                </button>
              </div>
            )}
            {images.length > 0 && (
              <>
                <ImageGrid images={images} onRemove={(id) => setImages((p) => p.filter((i) => i.id !== id))} />
                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setStep("configure")}
                    className="px-6 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-medium transition-colors"
                  >
                    Skip AI Enhancement
                  </button>
                  <button
                    onClick={() => setStep("enhance")}
                    className="px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium transition-colors"
                  >
                    Enhance with AI →
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {/* STEP: ENHANCE */}
        {step === "enhance" && (
          <>
            <div>
              <h2 className="text-xl font-semibold mb-1">AI Image Enhancement</h2>
              <p className="text-zinc-400 text-sm">
                GPT-4o will analyse your photos and generate additional 9:16 detail shots using DALL-E 3.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-4">
              {[
                { icon: "🔍", title: "Smart Analysis", desc: "GPT-4o reads every room and feature" },
                { icon: "📐", title: "9:16 Detail Shots", desc: "Portrait-format images generated for social" },
                { icon: "✨", title: "Up to 3 Extra Shots", desc: "Complementary AI-created property images" },
              ].map((item) => (
                <div key={item.title} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
                  <div className="text-2xl mb-2">{item.icon}</div>
                  <div className="text-sm font-medium mb-1">{item.title}</div>
                  <div className="text-xs text-zinc-400">{item.desc}</div>
                </div>
              ))}
            </div>
            <ImageGrid images={images} onRemove={(id) => setImages((p) => p.filter((i) => i.id !== id))} />
            <div className="flex gap-3">
              <button
                onClick={() => setStep("upload")}
                className="px-6 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-medium transition-colors"
              >
                ← Back
              </button>
              <button
                onClick={handleEnhance}
                disabled={isLoading}
                className="px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-medium transition-colors"
              >
                Enhance with AI →
              </button>
            </div>
          </>
        )}

        {/* STEP: CONFIGURE */}
        {step === "configure" && (
          <>
            <div>
              <h2 className="text-xl font-semibold mb-1">Configure Your Video</h2>
              <p className="text-zinc-400 text-sm">
                Choose a template, aspect ratios, and duration. We&apos;ll generate one video per selected ratio.
              </p>
            </div>

            {analysis && (
              <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-4 text-sm text-zinc-300 leading-relaxed">
                <p className="text-xs text-zinc-500 font-medium uppercase tracking-wider mb-2">AI Analysis</p>
                {analysis.slice(0, 300)}…
              </div>
            )}

            <ImageGrid images={images} onRemove={(id) => setImages((p) => p.filter((i) => i.id !== id))} />

            <TemplateSelector selected={selectedTemplate} onSelect={setSelectedTemplate} />

            {/* Aspect ratios */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
              <h3 className="font-semibold mb-1">Aspect Ratios</h3>
              <p className="text-sm text-zinc-400 mb-4">Select one or both — each generates a separate video</p>
              <div className="flex gap-3">
                {[
                  { ratio: "16:9", label: "Landscape", sub: "YouTube · Rightmove" },
                  { ratio: "9:16", label: "Portrait", sub: "Instagram · TikTok" },
                ].map(({ ratio, label, sub }) => (
                  <button
                    key={ratio}
                    onClick={() =>
                      setAspectRatios((prev) => {
                        const next = new Set(prev);
                        if (next.has(ratio)) next.delete(ratio);
                        else next.add(ratio);
                        return next;
                      })
                    }
                    className={`flex-1 py-4 rounded-xl border text-left px-4 transition-all ${
                      aspectRatios.has(ratio)
                        ? "border-blue-500 bg-blue-500/10"
                        : "border-zinc-700 bg-zinc-800/50 hover:border-zinc-600"
                    }`}
                  >
                    <div className="font-semibold text-sm">{ratio}</div>
                    <div className="text-xs text-zinc-300 mt-0.5">{label}</div>
                    <div className="text-xs text-zinc-500 mt-0.5">{sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Duration */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold">Duration</h3>
                <span className="text-blue-400 font-semibold">{duration}s</span>
              </div>
              <input
                type="range"
                min={4}
                max={15}
                step={1}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full"
              />
              <div className="flex justify-between text-xs text-zinc-500 mt-2">
                <span>4s (quick)</span>
                <span>Template default: {tmpl?.duration}s</span>
                <span>15s (full tour)</span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setStep(analysis ? "enhance" : "upload")}
                className="px-6 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-medium transition-colors"
              >
                ← Back
              </button>
              <button
                onClick={handleGenerate}
                disabled={isLoading || aspectRatios.size === 0 || images.length === 0}
                className="px-8 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-semibold transition-colors"
              >
                Generate {aspectRatios.size === 2 ? "2 Videos" : "Video"} →
              </button>
            </div>
          </>
        )}

        {/* STEP: RESULTS */}
        {step === "results" && (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold">Your Videos</h2>
                <p className="text-zinc-400 text-sm mt-0.5">Download or push directly to Rightmove via Street</p>
              </div>
              <button
                onClick={reset}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-medium transition-colors"
              >
                + New Property
              </button>
            </div>

            {generatedVideos.length === 0 ? (
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-12 text-center">
                <p className="text-zinc-400">No videos were generated. Try again with different settings.</p>
                <button
                  onClick={() => setStep("configure")}
                  className="mt-4 px-6 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-medium transition-colors"
                >
                  ← Back to configure
                </button>
              </div>
            ) : (
              <div className={`grid gap-6 ${generatedVideos.length > 1 ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1 max-w-lg"}`}>
                {generatedVideos.map((v) => (
                  <VideoCard
                    key={v.id}
                    video={v}
                    onPushToStreet={() => setStreetVideo(v)}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {streetVideo && (
        <StreetModal video={streetVideo} onClose={() => setStreetVideo(null)} />
      )}
    </div>
  );
}
