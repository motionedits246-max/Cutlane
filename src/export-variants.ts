export const exportVariants = {
  landscape: { name: "Landscape 16:9", width: 1920, height: 1080 },
  portrait: { name: "Portrait 9:16", width: 1080, height: 1920 },
  square: { name: "Square 1:1", width: 1080, height: 1080 },
};

export type ExportVariant = keyof typeof exportVariants;

export const exportFormats = {
  h264: { label: "MP4 (H.264)", kind: "video" },
  hevc: { label: "MP4 (H.265 / HEVC)", kind: "video" },
  webm: { label: "WebM (VP9)", kind: "video" },
  gif: { label: "Animated GIF", kind: "animation" },
  webp: { label: "Animated WebP", kind: "animation" },
  apng: { label: "Animated PNG (APNG)", kind: "animation" },
  png: { label: "PNG at playhead", kind: "still" },
  jpg: { label: "JPEG at playhead", kind: "still" },
  mp3: { label: "MP3 audio", kind: "audio" },
  wav: { label: "WAV audio", kind: "audio" },
} as const;

export type ExportFormat = keyof typeof exportFormats;

export const exportResolutions = {
  hd: { label: "YouTube · 1920 × 1080", width: 1920, height: 1080 },
  uhd: { label: "YouTube 4K · 3840 × 2160", width: 3840, height: 2160 },
  vertical: { label: "Vertical · 1080 × 1920", width: 1080, height: 1920 },
  square: { label: "Square · 1080 × 1080", width: 1080, height: 1080 },
};

export type ExportResolution = keyof typeof exportResolutions | "project" | "half" | "custom";
