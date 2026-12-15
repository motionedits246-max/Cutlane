/**
 * Remotion-compatible cover video compositions for Cutlane Home screen cards.
 * Can be rendered to MP4/WebM via Remotion CLI (`npx remotion render`) while
 * `src/animated-covers.tsx` plays the same mathematical loops live at 60 FPS
 * inside the desktop app with zero binary bloat.
 */

export interface RemotionCoverSpec {
  id: string;
  title: string;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  palette: [string, string, string];
}

export const CUTLANE_REMOTION_COVERS: RemotionCoverSpec[] = [
  {
    id: "CutlanePhotoCover",
    title: "Photo Studio",
    width: 640,
    height: 320,
    fps: 30,
    durationInFrames: 150,
    palette: ["#0b1526", "#153257", "#38bdf8"],
  },
  {
    id: "CutlaneCutoutCover",
    title: "AI Cutout",
    width: 640,
    height: 320,
    fps: 30,
    durationInFrames: 150,
    palette: ["#121024", "#1e1b4b", "#c084fc"],
  },
  {
    id: "CutlaneMotionCover",
    title: "Motion Graphics",
    width: 640,
    height: 320,
    fps: 30,
    durationInFrames: 150,
    palette: ["#0b191c", "#0f2933", "#2dd4bf"],
  },
  {
    id: "CutlaneColorCover",
    title: "Color Grading",
    width: 640,
    height: 320,
    fps: 30,
    durationInFrames: 150,
    palette: ["#191118", "#1d1424", "#4f8cff"],
  },
];

export function interpolateFrame(frame: number, durationInFrames: number): number {
  const phase = (frame % durationInFrames) / Math.max(1, durationInFrames);
  return Math.sin(phase * Math.PI * 2) * 0.5 + 0.5;
}
