export interface VideoTemplate {
  id: string;
  name: string;
  description: string;
  prompt: string;
  emoji: string;
  duration: number;
}

export const VIDEO_TEMPLATES: VideoTemplate[] = [
  {
    id: "cinematic",
    name: "Cinematic Tour",
    description: "Smooth, slow panning shots with a premium feel",
    prompt:
      "Cinematic real estate walkthrough, slow smooth camera pan revealing the property interior, professional cinematography, warm golden lighting, luxury lifestyle feel, steady cam movement, high-end property showcase",
    emoji: "🎬",
    duration: 8,
  },
  {
    id: "quick-highlights",
    name: "Quick Highlights",
    description: "Fast-paced, energetic cuts ideal for social media",
    prompt:
      "Dynamic property highlight reel, energetic camera movement, fast reveal of key features, modern real estate video, bright natural lighting, impactful visual storytelling, social media ready",
    emoji: "⚡",
    duration: 5,
  },
  {
    id: "luxury",
    name: "Luxury Showcase",
    description: "Ultra-premium slow motion with atmospheric lighting",
    prompt:
      "Ultra-luxury property showcase, slow motion camera drift, golden hour atmosphere, premium finishes highlighted, aspirational lifestyle, architectural beauty, high-net-worth real estate marketing",
    emoji: "✨",
    duration: 10,
  },
  {
    id: "exterior",
    name: "Exterior Reveal",
    description: "Dramatic exterior approach and kerb appeal focus",
    prompt:
      "Dramatic property exterior reveal, sweeping approach to the front of the house, kerb appeal showcase, beautiful landscaping and architecture, neighbourhood context, aspirational street scene",
    emoji: "🏡",
    duration: 8,
  },
  {
    id: "interior-story",
    name: "Interior Story",
    description: "Intimate detail shots of premium finishes and features",
    prompt:
      "Intimate interior property tour, close-up detail shots of premium finishes, kitchen worktops, architectural details, natural light through windows, lifestyle real estate photography in motion",
    emoji: "🛋️",
    duration: 8,
  },
  {
    id: "social-reel",
    name: "Social Reel",
    description: "Optimised for Instagram & TikTok vertical video",
    prompt:
      "Vertical social media property reel, modern aesthetic, trending real estate content style, punchy visual transitions, appealing property features, designed for Instagram and TikTok engagement",
    emoji: "📱",
    duration: 6,
  },
];
