import { Select } from "./select";
import {
  Brackets,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Maximize,
  Pause,
  Play,
  Plus,
} from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from "react";
import { AudioWaveStage } from "./audio-previewer";
import { mediaUrl } from "./desktop";
import { clamp, roundTime, timecode, type Asset, type EditRange, type SourceSubclip, type Track } from "./model";

export type SourceEdit = (mode: "insert" | "overwrite") => boolean;
export type SourceSession = { current: number; markIn?: number; markOut?: number };
export type SourcePlaybackControl = {
  togglePlay: () => void;
  pause: () => void;
  shuttle: (direction: -1 | 1) => void;
  step: (delta: -1 | 1) => void;
  isPlayable: boolean;
};

/** Resolve Source playhead and In/Out marks, letting an active session override initialRange including cleared marks. */
export function initialSourceSession(
  asset: Pick<Asset, "initialRange">,
  jump?: { time: number },
  saved?: SourceSession,
): SourceSession {
  return {
    current: jump?.time ?? saved?.current ?? 0,
    markIn: saved ? saved.markIn : asset.initialRange?.start,
    markOut: saved ? saved.markOut : asset.initialRange?.end,
  };
}

/** Resolve explicit Source range or full source span when saved-shot marks were cleared inside SourceViewer. */
export function effectiveSourceRange(
  asset: Pick<Asset, "duration" | "initialRange">,
  range?: EditRange,
): EditRange | undefined {
  if (range) return range;
  return asset.initialRange && asset.duration > 0 ? { start: 0, end: asset.duration } : undefined;
}

export function SourceViewer({
  asset,
  fps,
  jump,
  initialSession,
  onSessionChange,
  playing,
  pauseProgram,
  add,
  drag,
  reveal,
  ignoreClick,
  tracks,
  audioTracks,
  edit,
  editRef,
  playbackRef,
  fourPoint,
  saveSubclip,
  deleteSubclip,
  previewPath,
  onPreviewError,
}: {
  asset: Asset;
  fps: number;
  previewPath: string;
  onPreviewError?: (asset: Asset, path: string) => void;
  jump?: { time: number };
  initialSession?: SourceSession;
  onSessionChange?: (session: SourceSession) => void;
  playing: boolean;
  pauseProgram: () => void;
  close?: () => void;
  reveal?: (time: number) => void;
  ignoreClick: () => boolean;
  add: (range?: EditRange) => void;
  drag: (event: PointerEvent<HTMLButtonElement>, range?: EditRange) => void;
  tracks: Track[];
  audioTracks: Track[];
  editRef: Ref<SourceEdit>;
  playbackRef?: Ref<SourcePlaybackControl>;
  fourPoint?: (track: Track, mode: "fit" | "ripple", range: EditRange) => void;
  saveSubclip: (name: string, range: EditRange) => void;
  deleteSubclip: (id: string) => void;
  edit: (
    track: Track,
    mode: "insert" | "overwrite",
    range?: EditRange,
    audio?: Track,
    channel?: "stereo" | "left" | "right",
  ) => void;
}) {
  const media = useRef<HTMLMediaElement | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const initialState = initialSourceSession(asset, jump, initialSession);
  const [current, setCurrent] = useState(initialState.current);
  const [measuredDuration, setMeasuredDuration] = useState(0);
  const [sourcePlaying, setSourcePlaying] = useState(false);
  const [markIn, setIn] = useState(initialState.markIn);
  const [markOut, setOut] = useState(initialState.markOut);
  const pendingRestoreTime = useRef<number | undefined>(initialState.current);
  const [unavailable, setUnavailable] = useState(false);
  const [targetId, setTargetId] = useState("");
  const [audioId, setAudioId] = useState("");
  const [channel, setChannel] = useState<"stereo" | "left" | "right">("stereo");
  const audioTarget = audioTracks.find(({ id }) => id === audioId);
  const [named, setNamed] = useState("");
  const [subclipName, setSubclipName] = useState("");
  const target = tracks.find(({ id }) => id === targetId) ?? tracks[0];
  const url = mediaUrl(previewPath);
  const effectiveDuration = Math.max(asset.duration, measuredDuration);
  const frameRate = asset.fps ? clamp(Math.round(asset.fps), 1, 120) : fps;
  const minimum = Math.min(effectiveDuration, 1 / fps);
  const start = markIn ?? 0;
  const end = markOut ?? effectiveDuration;
  const marked = markIn !== undefined || markOut !== undefined;
  const range = marked ? { start, end } : undefined;

  function loadSubclip(item: SourceSubclip | undefined) {
    if (!item) return;
    setIn(clamp(item.start, 0, Math.max(0, asset.duration - minimum)));
    setOut(clamp(item.end, Math.min(asset.duration, item.start + minimum), asset.duration));
    setNamed(item.id);
    seek(item.start);
  }

  function seek(time: number) {
    const value = clamp(time, 0, Math.max(effectiveDuration, 0));
    setCurrent(value);
    if (media.current && media.current.readyState >= 1) media.current.currentTime = value;
  }

  function toggleSourcePlay() {
    const el = media.current;
    if (!el || unavailable || !url || asset.kind === "image") return;
    if (el.paused) {
      pauseProgram();
      if (el.currentTime >= Math.max(0, asset.duration - 0.04)) {
        el.currentTime = markIn ?? 0;
      }
      void el.play().catch(() => setSourcePlaying(false));
    } else {
      el.pause();
    }
  }

  const apply: SourceEdit = (mode) => {
    if (!target || unavailable || !url) return false;
    edit(target, mode, range, audioTarget, channel);
    return true;
  };
  useImperativeHandle(editRef, () => apply);
  useImperativeHandle(
    playbackRef,
    () => ({
      isPlayable: asset.kind !== "image",
      togglePlay: toggleSourcePlay,
      pause: () => {
        if (media.current) {
          media.current.playbackRate = 1;
          media.current.pause();
        }
      },
      shuttle: (direction) => {
        const el = media.current;
        if (!el || unavailable || !url || asset.kind === "image") return;
        pauseProgram();
        if (direction > 0) {
          const nextRate = el.paused ? 1 : Math.min(4, (el.playbackRate || 1) * 2);
          el.playbackRate = nextRate;
          if (el.paused) void el.play().catch(() => setSourcePlaying(false));
        } else {
          el.pause();
          el.playbackRate = 1;
          seek(current - 1 / frameRate);
        }
      },
      step: (delta) => seek(current + delta / frameRate),
    }),
    [asset.kind, current, frameRate, unavailable, url, markIn],
  );

  const onSessionChangeRef = useRef(onSessionChange);
  onSessionChangeRef.current = onSessionChange;

  useEffect(() => {
    onSessionChangeRef.current?.({ current, markIn, markOut });
  }, [asset.id, current, markIn, markOut]);
  useEffect(() => {
    if (jump) seek(jump.time);
  }, [jump]);
  useEffect(() => {
    if (playing) media.current?.pause();
  }, [playing]);

  const handlers = {
    onLoadedMetadata: (event: React.SyntheticEvent<HTMLMediaElement>) => {
      const dur = event.currentTarget.duration;
      if (Number.isFinite(dur) && dur > 0) setMeasuredDuration(dur);
      const restoreAt = jump?.time ?? pendingRestoreTime.current;
      pendingRestoreTime.current = undefined;
      if (restoreAt !== undefined) {
        const bounded = clamp(restoreAt, 0, Math.max(dur || asset.duration, 0));
        event.currentTarget.currentTime = bounded;
        setCurrent(bounded);
      }
    },
    onTimeUpdate: (event: React.SyntheticEvent<HTMLMediaElement>) => {
      const next = event.currentTarget.currentTime;
      setCurrent(next);
      if (markOut !== undefined && sourcePlaying && next >= markOut) {
        event.currentTarget.pause();
        event.currentTarget.currentTime = markOut;
      }
    },
    onPlay: () => {
      pauseProgram();
      setSourcePlaying(true);
    },
    onPause: () => setSourcePlaying(false),
    onEnded: () => setSourcePlaying(false),
    onError: () => {
      setUnavailable(true);
      setSourcePlaying(false);
      onPreviewError?.(asset, previewPath);
    },
  };

  return (
    <>
      <div className="viewer-body source-main-body" ref={stageRef}>
        <div className="viewer-stage source-main-stage">
          {unavailable || !url ? (
            <span className="muted">Source unavailable</span>
          ) : asset.kind === "image" ? (
            <img className="source-main-media" src={url} alt={asset.name} onError={handlers.onError} />
          ) : asset.kind === "audio" ? (
            <div className="source-main-audio">
              <audio
                src={url}
                preload="metadata"
                ref={(node) => {
                  media.current = node;
                }}
                {...handlers}
              />
              <AudioWaveStage
                asset={asset}
                currentTime={current}
                duration={effectiveDuration}
                markIn={markIn}
                markOut={markOut}
                onSeek={seek}
              />
            </div>
          ) : (
            <video
              className="source-main-media"
              src={url}
              preload="metadata"
              playsInline
              onClick={toggleSourcePlay}
              ref={(node) => {
                media.current = node;
              }}
              {...handlers}
            />
          )}
        </div>
      </div>
      <div className="transport-panel source-main-transport">
        {asset.kind !== "image" && (
          <input
            className="viewer-scrub"
            aria-label="Source playhead"
            type="range"
            min={0}
            max={effectiveDuration || 1}
            step={1 / frameRate}
            value={Math.min(current, effectiveDuration || 1)}
            style={
              {
                "--scrub-pct": `${effectiveDuration > 0 ? clamp((current / effectiveDuration) * 100, 0, 100) : 0}%`,
              } as React.CSSProperties
            }
            disabled={unavailable}
            onChange={(event) => seek(+event.currentTarget.value)}
          />
        )}
        <div className="transport">
          <div className="viewer-tools source-compact-tools">
            {asset.kind !== "image" && (
              <>
                <button
                  type="button"
                  aria-label="Mark source in"
                  title="Mark In"
                  disabled={unavailable}
                  onClick={() => setIn(clamp(roundTime(current, frameRate), 0, Math.max(0, end - minimum)))}
                >
                  In
                </button>
                <button
                  type="button"
                  aria-label="Mark source out"
                  title="Mark Out"
                  disabled={unavailable}
                  onClick={() => setOut(clamp(roundTime(current, frameRate), start + minimum, effectiveDuration))}
                >
                  Out
                </button>
                {marked && (
                  <button
                    type="button"
                    aria-label="Clear source marks"
                    title="Clear marks"
                    onClick={() => {
                      setIn(undefined);
                      setOut(undefined);
                    }}
                  >
                    <Brackets size={13} />
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              className="primary source-add-btn"
              disabled={unavailable || !url}
              title="Add to timeline (or drag)"
              onPointerDown={(event) => drag(event, range)}
              onClick={() => {
                if (!ignoreClick()) add(range);
              }}
            >
              <Plus size={13} /> {marked ? "Add range" : "Add"}
            </button>
            {target && (
              <details className="source-edit-popover">
                <summary title="Edit at timeline playhead">Edit</summary>
                <div className="source-edit-menu">
                  <label className="field">
                    <span>Track</span>
                    <Select
                      aria-label="Source edit target"
                      value={target.id}
                      onChange={(value) => setTargetId(value)}
                    >
                      {tracks.map(({ id, name }) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </Select>
                  </label>
                  {audioTracks.length > 0 && (
                    <label className="field">
                      <span>Source audio</span>
                      <Select aria-label="Source audio" value={audioTarget?.id ?? ""} onChange={(value) => setAudioId(value)}>
                        <option value="">Keep with picture</option>
                        {audioTracks.map(({ id, name }) => (
                          <option key={id} value={id}>
                            {name}
                          </option>
                        ))}
                      </Select>
                    </label>
                  )}
                  {audioTarget && (
                    <label className="field">
                      <span>Channels</span>
                      <Select aria-label="Source audio channels"
                        value={channel}
                        onChange={(value) =>
                          setChannel(
                            value === "left"
                              ? "left"
                              : value === "right"
                                ? "right"
                                : "stereo",
                          )
                        }
                      >
                        <option value="stereo">Original</option>
                        <option value="left">Left</option>
                        <option value="right">Right</option>
                      </Select>
                    </label>
                  )}
                  <div className="property-tools">
                    <button type="button" disabled={unavailable || !url} onClick={() => apply("insert")}>
                      Insert
                    </button>
                    <button type="button" disabled={unavailable || !url} onClick={() => apply("overwrite")}>
                      Overwrite
                    </button>
                  </div>
                  {fourPoint && range && (
                    <div className="property-tools">
                      <button type="button" disabled={unavailable || !url} onClick={() => fourPoint(target, "fit", range)}>
                        Fit In/Out
                      </button>
                      <button
                        type="button"
                        disabled={unavailable || !url}
                        onClick={() => fourPoint(target, "ripple", range)}
                      >
                        Ripple In/Out
                      </button>
                    </div>
                  )}
                  {!!asset.sourceRanges?.length && (
                    <label className="field">
                      <span>Subclip</span>
                      <div className="source-subclip-row">
                        <Select
                          aria-label="Saved subclip"
                          value={named}
                          onChange={(value) => {
                            const id = value;
                            setNamed(id);
                            loadSubclip(asset.sourceRanges?.find((item) => item.id === id));
                          }}
                        >
                          <option value="">Select subclip</option>
                          {asset.sourceRanges.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </Select>
                        {named && (
                          <button
                            type="button"
                            onClick={() => {
                              deleteSubclip(named);
                              setNamed("");
                            }}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </label>
                  )}
                  {range && end - start >= minimum - 0.00001 && (
                    <form
                      className="source-subclip"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const name = subclipName.trim();
                        if (!name) return;
                        saveSubclip(name, range);
                        setSubclipName("");
                      }}
                    >
                      <input
                        aria-label="Subclip name"
                        placeholder="Subclip name"
                        maxLength={70}
                        value={subclipName}
                        onChange={(event) => setSubclipName(event.target.value)}
                      />
                      <button type="submit" disabled={!subclipName.trim()}>
                        Save
                      </button>
                    </form>
                  )}
                </div>
              </details>
            )}
          </div>
          <div className="transport-actions">
            {asset.kind !== "image" && (
              <>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Previous frame"
                  disabled={unavailable}
                  onClick={() => seek(current - 1 / frameRate)}
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  className="icon-button transport-play-btn"
                  aria-label={sourcePlaying ? "Pause source" : "Play source"}
                  disabled={unavailable || !url}
                  onClick={toggleSourcePlay}
                >
                  {sourcePlaying ? <Pause size={15} /> : <Play size={15} />}
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Next frame"
                  disabled={unavailable}
                  onClick={() => seek(current + 1 / frameRate)}
                >
                  <ChevronRight size={15} />
                </button>
              </>
            )}
          </div>
          <div className="timecode">
            <b>{timecode(current, frameRate)}</b>
            <span>/ {timecode(effectiveDuration, frameRate)}</span>
            {reveal && (
              <button
                type="button"
                className="icon-button"
                aria-label="Reveal on timeline"
                title="Reveal on timeline"
                onClick={() => reveal(current)}
              >
                <Crosshair size={13} />
              </button>
            )}
            <button
              type="button"
              className="icon-button"
              aria-label="Fullscreen source"
              title="Fullscreen"
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
                else void stageRef.current?.requestFullscreen().catch(() => {});
              }}
            >
              <Maximize size={14} />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
