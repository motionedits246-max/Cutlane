import { Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Asset } from "./model";

export const sampleWaveform = (peaks: number[] | undefined, count: number): number[] => {
  if (peaks && peaks.length > 0) {
    const out: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const start = Math.floor((i / count) * peaks.length);
      const end = Math.max(start + 1, Math.floor(((i + 1) / count) * peaks.length));
      let peak = 0;
      for (let j = start; j < end; j += 1) {
        peak = Math.max(peak, Math.abs(peaks[j] ?? 0));
      }
      out.push(Math.max(0.08, Math.min(1, peak)));
    }
    return out;
  }
  return Array.from({ length: count }, (_, i) => {
    const wave = Math.abs(Math.sin(i * 0.45 + 0.6) * 0.5 + Math.cos(i * 0.19) * 0.35);
    return Math.max(0.14, Math.min(0.92, wave));
  });
};

export const formatAudioTime = (seconds: number) => {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
};

type AudioHubListener = () => void;

class SharedAudioPreviewController {
  private audio: HTMLAudioElement | null = null;
  private activeId: string | null = null;
  private currentTime = 0;
  private duration = 0;
  private playing = false;
  private rangeEnd: number | undefined;
  private pendingSeek: number | null = null;
  private listeners = new Set<AudioHubListener>();

  subscribe(listener: AudioHubListener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }

  state(assetId: string) {
    if (this.activeId !== assetId) {
      return { active: false, playing: false, currentTime: 0, duration: 0 };
    }
    return {
      active: true,
      playing: this.playing,
      currentTime: this.currentTime,
      duration: this.duration,
    };
  }

  pause() {
    this.audio?.pause();
    this.playing = false;
    this.emit();
  }

  seek(assetId: string, url: string | undefined, at: number, autoplay = false, stopAt?: number) {
    if (!url) return;
    const clamped = Math.max(0, at);
    if (this.activeId !== assetId || !this.audio || this.audio.src !== url) {
      this.load(assetId, url, clamped, autoplay, stopAt);
      return;
    }
    this.rangeEnd = stopAt;
    if (this.audio.readyState >= 1) {
      this.pendingSeek = null;
      this.audio.currentTime = clamped;
    } else {
      this.pendingSeek = clamped;
    }
    this.currentTime = clamped;
    if (autoplay) {
      void this.audio.play().catch(() => {
        this.playing = false;
        this.emit();
      });
      this.playing = true;
    }
    this.emit();
  }

  toggle(assetId: string, url: string | undefined, startAt = 0, stopAt?: number) {
    if (!url) return;
    if (this.activeId === assetId && this.audio && this.audio.src === url) {
      this.rangeEnd = stopAt;
      if (this.playing) {
        this.pause();
      } else {
        if (
          this.pendingSeek === null &&
          this.audio.readyState >= 1 &&
          stopAt !== undefined &&
          (this.audio.currentTime >= stopAt - 0.04 || this.audio.currentTime < startAt)
        ) {
          this.audio.currentTime = Math.max(0, startAt);
          this.currentTime = this.audio.currentTime;
        }
        void this.audio.play().catch(() => {
          this.playing = false;
          this.emit();
        });
        this.playing = true;
        this.emit();
      }
      return;
    }
    this.load(assetId, url, startAt, true, stopAt);
  }

  private load(assetId: string, url: string, startAt: number, autoplay: boolean, stopAt?: number) {
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
    }
    const element = new Audio(url);
    element.preload = "metadata";
    this.audio = element;
    this.activeId = assetId;
    this.pendingSeek = Math.max(0, startAt);
    this.currentTime = this.pendingSeek;
    this.duration = 0;
    this.playing = autoplay;
    this.rangeEnd = stopAt;

    element.addEventListener("loadedmetadata", () => {
      if (this.audio !== element) return;
      this.duration = Number.isFinite(element.duration) ? element.duration : 0;
      const target = this.pendingSeek;
      this.pendingSeek = null;
      if (target !== null && target > 0 && Number.isFinite(element.duration) && element.duration > 0) {
        element.currentTime = Math.min(target, element.duration);
        this.currentTime = element.currentTime;
      }
      this.emit();
    });
    element.addEventListener("timeupdate", () => {
      if (this.audio !== element) return;
      if (this.pendingSeek !== null || element.readyState < 1) return;
      this.currentTime = element.currentTime;
      if (this.rangeEnd !== undefined && this.currentTime >= this.rangeEnd) {
        element.pause();
        element.currentTime = this.rangeEnd;
        this.playing = false;
      }
      this.emit();
    });
    element.addEventListener("ended", () => {
      if (this.audio !== element) return;
      this.playing = false;
      this.currentTime = 0;
      this.emit();
    });
    element.addEventListener("pause", () => {
      if (this.audio !== element) return;
      this.playing = false;
      this.emit();
    });
    element.addEventListener("play", () => {
      if (this.audio !== element) return;
      this.playing = true;
      this.emit();
    });

    if (autoplay) {
      void element.play().catch(() => {
        if (this.audio !== element) return;
        this.playing = false;
        this.emit();
      });
    }
    this.emit();
  }
}

export const audioPreviewHub = new SharedAudioPreviewController();

export function useAudioPreviewState(assetId: string) {
  const [state, setState] = useState(() => audioPreviewHub.state(assetId));
  useEffect(() => {
    setState(audioPreviewHub.state(assetId));
    return audioPreviewHub.subscribe(() => setState(audioPreviewHub.state(assetId)));
  }, [assetId]);
  return state;
}

export function AudioCardWavePreview({
  asset,
  url,
  pauseProgram,
}: {
  asset: Asset;
  url?: string;
  pauseProgram: () => void;
}) {
  const bars = useMemo(() => sampleWaveform(asset.peaks, 40), [asset.peaks]);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const state = useAudioPreviewState(asset.id);
  const totalDuration = asset.duration > 0 ? asset.duration : state.duration;
  const playRatio = totalDuration > 0 && state.active ? Math.min(1, state.currentTime / totalDuration) : 0;

  return (
    <div
      className={`audio-wave-preview${state.playing ? " is-playing" : ""}`}
      onMouseMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        if (rect.width <= 0) return;
        setHoverRatio(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)));
      }}
      onMouseLeave={() => setHoverRatio(null)}
    >
      <div className="audio-wave-bars" aria-hidden="true">
        {bars.map((amplitude, index) => {
          const barRatio = (index + 0.5) / bars.length;
          const played = state.active && barRatio <= playRatio;
          const hovered = hoverRatio !== null && Math.abs(barRatio - hoverRatio) < 0.04;
          return (
            <i
              key={index}
              className={`${played ? "is-played" : ""} ${hovered ? "is-hovered" : ""}`.trim()}
              style={{ height: `${Math.round(amplitude * 100)}%` }}
            />
          );
        })}
      </div>
      {state.active && (
        <span className="audio-wave-playhead" style={{ left: `${playRatio * 100}%` }} aria-hidden="true" />
      )}
      {hoverRatio !== null && (
        <>
          <span className="audio-wave-scrub" style={{ left: `${hoverRatio * 100}%` }} aria-hidden="true" />
          <span className="audio-wave-time">{formatAudioTime(hoverRatio * totalDuration)}</span>
        </>
      )}
      {url && (
        <span className="audio-wave-action-badge" aria-hidden="true">
          {state.playing ? formatAudioTime(state.currentTime) : null}
        </span>
      )}
      {url && (
        <span
          role="button"
          tabIndex={-1}
          aria-label={state.playing ? `Pause ${asset.name}` : `Play ${asset.name}`}
          title={state.playing ? "Pause audio" : "Play audio"}
          className={`audio-wave-toggle${state.playing ? " is-playing" : ""}`}
          onPointerDown={(event) => {
            event.stopPropagation();
          }}
          onClick={(event) => {
            event.stopPropagation();
            pauseProgram();
            if (!state.playing && hoverRatio !== null && totalDuration > 0 && (!state.active || state.currentTime === 0)) {
              audioPreviewHub.seek(asset.id, url, hoverRatio * totalDuration, true);
            } else {
              audioPreviewHub.toggle(asset.id, url, 0);
            }
          }}
          onDoubleClick={(event) => {
            event.stopPropagation();
          }}
        >
          {state.playing ? <Pause size={12} /> : <Play size={12} />}
        </span>
      )}
    </div>
  );
}

export function AudioWaveStage({
  asset,
  currentTime,
  duration,
  markIn,
  markOut,
  onSeek,
}: {
  asset: Asset;
  currentTime: number;
  duration: number;
  markIn?: number;
  markOut?: number;
  onSeek: (time: number) => void;
}) {
  const bars = useMemo(() => sampleWaveform(asset.peaks, 104), [asset.id, asset.peaks]);
  const scrubbing = useRef(false);
  const safeDuration = Math.max(0.05, duration);
  const playRatio = Math.max(0, Math.min(1, currentTime / safeDuration));
  const hasRange = markIn !== undefined || markOut !== undefined;
  const start = markIn ?? 0;
  const end = markOut ?? safeDuration;

  const scrubAt = (element: HTMLDivElement, clientX: number) => {
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(ratio * safeDuration);
  };

  return (
    <div
      className="source-audio-stage"
      role="slider"
      aria-label={`Waveform scrub for ${asset.name}`}
      aria-valuemin={0}
      aria-valuemax={Number(safeDuration.toFixed(2))}
      aria-valuenow={Number(currentTime.toFixed(2))}
      tabIndex={0}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        scrubbing.current = true;
        scrubAt(event.currentTarget, event.clientX);
      }}
      onPointerMove={(event) => {
        if (!scrubbing.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        scrubAt(event.currentTarget, event.clientX);
      }}
      onPointerUp={() => {
        scrubbing.current = false;
      }}
      onPointerCancel={() => {
        scrubbing.current = false;
      }}
    >
      {hasRange && end > start && (
        <div
          className="audio-dock-range"
          style={{
            left: `${(start / safeDuration) * 100}%`,
            width: `${((end - start) / safeDuration) * 100}%`,
          }}
        />
      )}
      <div className="source-audio-bars" aria-hidden="true">
        {bars.map((amplitude, index) => {
          const barRatio = (index + 0.5) / bars.length;
          return (
            <i
              key={index}
              className={barRatio <= playRatio ? "is-played" : ""}
              style={{ height: `${Math.round(amplitude * 100)}%` }}
            />
          );
        })}
      </div>
      <div className="audio-dock-playhead" style={{ left: `${playRatio * 100}%` }} aria-hidden="true" />
    </div>
  );
}
