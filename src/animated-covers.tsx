import { useEffect, useRef } from "react";

export type CoverKind = "photo" | "cutout" | "motion" | "color";

function drawCoverFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: CoverKind,
  t: number,
) {
  ctx.clearRect(0, 0, w, h);

  if (kind === "photo") {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#0b1526");
    grad.addColorStop(0.55, "#153257");
    grad.addColorStop(1, "#0d1b2a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Animated aperture rings & floating layers
    const cx = w * 0.54;
    const cy = h * 0.5;
    for (let i = 0; i < 3; i++) {
      const r = 24 + i * 18 + Math.sin(t * 1.8 + i * 1.1) * 4;
      ctx.strokeStyle = i === 0 ? "rgba(56,189,248,0.85)" : "rgba(79,140,255,0.35)";
      ctx.lineWidth = i === 0 ? 2 : 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, t * (i % 2 === 0 ? 0.6 : -0.5), t * (i % 2 === 0 ? 0.6 : -0.5) + Math.PI * 1.5);
      ctx.stroke();
    }
    // Floating photo frame card
    const offset = Math.sin(t * 1.4) * 5;
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.strokeStyle = "rgba(56,189,248,0.65)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(w * 0.16, h * 0.24 + offset, w * 0.34, h * 0.52, 8);
    ctx.fill();
    ctx.stroke();

    // Animated scan line
    const scanX = w * 0.16 + ((Math.sin(t * 1.1) + 1) * 0.5) * (w * 0.34);
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.moveTo(scanX, h * 0.24 + offset);
    ctx.lineTo(scanX, h * 0.76 + offset);
    ctx.stroke();
    return;
  }

  if (kind === "cutout") {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#121024");
    grad.addColorStop(1, "#1e1b4b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle checkerboard transparency grid
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    const cell = 14;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        if (((x / cell + y / cell) & 1) === 0) ctx.fillRect(x, y, cell, cell);
      }
    }

    // Subject silhouette pulsing with neon mask outline
    const pulse = 1 + Math.sin(t * 2.2) * 0.04;
    ctx.save();
    ctx.translate(w * 0.5, h * 0.54);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = "rgba(168,85,247,0.28)";
    ctx.strokeStyle = "#c084fc";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -t * 18;
    ctx.beginPath();
    ctx.arc(0, -18, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-30, 4, 60, 34, 14);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (kind === "motion") {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#0b191c");
    grad.addColorStop(1, "#0f2933");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Bezier motion curve + moving keyframe playhead
    ctx.strokeStyle = "rgba(45,212,191,0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, h * 0.72);
    ctx.bezierCurveTo(w * 0.35, h * 0.15, w * 0.65, h * 0.85, w - 20, h * 0.28);
    ctx.stroke();

    const u = (Math.sin(t * 1.6) + 1) * 0.5;
    const bx =
      Math.pow(1 - u, 3) * 20 +
      3 * Math.pow(1 - u, 2) * u * (w * 0.35) +
      3 * (1 - u) * u * u * (w * 0.65) +
      u * u * u * (w - 20);
    const by =
      Math.pow(1 - u, 3) * (h * 0.72) +
      3 * Math.pow(1 - u, 2) * u * (h * 0.15) +
      3 * (1 - u) * u * u * (h * 0.85) +
      u * u * u * (h * 0.28);

    ctx.fillStyle = "#2dd4bf";
    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Animated timeline bars
    for (let i = 0; i < 4; i++) {
      const barW = 44 + ((i * 29) % 55);
      const x = ((t * (24 + i * 8) + i * 50) % (w + barW)) - barW;
      ctx.fillStyle = i % 2 === 0 ? "rgba(56,189,248,0.28)" : "rgba(45,212,191,0.28)";
      ctx.beginPath();
      ctx.roundRect(x, h - 28 + (i % 2) * 10, barW, 6, 3);
      ctx.fill();
    }
    return;
  }

  // Color grading animated RGB waveform + color wheels
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#191118");
  grad.addColorStop(0.5, "#1d1424");
  grad.addColorStop(1, "#0f172a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const colors = ["rgba(244,93,109,0.65)", "rgba(52,211,153,0.65)", "rgba(79,140,255,0.7)"];
  colors.forEach((col, idx) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 6) {
      const y =
        h * 0.52 +
        Math.sin(x * 0.035 + t * (1.8 + idx * 0.35) + idx * 1.4) * 18 +
        Math.cos(x * 0.015 - t * 1.1) * 10;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  });
}

export function AnimatedToolCover({ kind }: { kind: CoverKind }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();

    const render = (now: number) => {
      const motionOff =
        document.documentElement.dataset.motion === "off" ||
        document.documentElement.dataset.ambientPaused === "true";
      const t = motionOff ? 1.2 : (now - start) / 1000;
      drawCoverFrame(ctx, canvas.width, canvas.height, kind, t);
      if (!motionOff) {
        raf = window.requestAnimationFrame(render);
      }
    };

    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [kind]);

  return (
    <canvas
      ref={ref}
      width={320}
      height={160}
      className="home-animated-cover"
      aria-hidden="true"
    />
  );
}

export function HomeHeroMotionBanner() {
  return (
    <div className="home-hero-motion" aria-hidden="true">
      <div className="home-hero-orb orb-a" />
      <div className="home-hero-orb orb-b" />
      <svg className="home-hero-wave" viewBox="0 0 1200 120" preserveAspectRatio="none">
        <path d="M0,64 C240,115 480,10 720,64 C960,118 1100,32 1200,56 L1200,120 L0,120 Z" />
      </svg>
    </div>
  );
}
