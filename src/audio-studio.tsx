import { AudioWaveform, Equal, Lock, Mic, Music2, SlidersHorizontal, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { channelDbReadout, dbToGainPercent, gainPercentToDb, limit, type AudioMix, type AudioStrip } from "./audio-mix";
import { Select } from "./select";
import { StockAudioPanel } from "./stock-audio-panel";
import type { Sound } from "./stock-sounds";
import type { Clip, Project, Track } from "./model";

const BASE_METER_TICKS: { db: number; label: string; topPct: number }[] = [
  { db: 6, label: "6", topPct: 0 },
  { db: 0, label: "0", topPct: 16 },
  { db: -6, label: "-6", topPct: 31 },
  { db: -12, label: "-12", topPct: 45 },
  { db: -20, label: "-20", topPct: 59 },
  { db: -30, label: "-30", topPct: 73 },
  { db: -50, label: "-50", topPct: 86 },
  { db: -60, label: "-∞", topPct: 100 },
];

export type MeterSourceKind = "live" | "estimated" | "idle";

/** Auto-scale meter ceiling (+6 dB default; expands dynamically with +2-3 dB headroom when peaks exceed +3.5 dB). */
export function computeAutoMeterCeiling(peakDb: number): number {
  if (!Number.isFinite(peakDb) || peakDb <= 3.5) return 6;
  return Math.min(36, Math.max(6, Math.ceil(peakDb + 2.5)));
}

/** Build Y-axis ticks dynamically for either default +6 dB or auto-scaled ceiling (e.g. +10, +15 dB). */
export function buildMeterTicks(topDb = 6): { db: number; label: string; topPct: number }[] {
  const safeTop = Math.max(6, Math.round(topDb));
  if (safeTop <= 6) return BASE_METER_TICKS;
  const zeroTop = limit(Math.round(16 + (safeTop - 6) * 1.4), 16, 36);
  const scaleNeg = (basePct: number) => Number((zeroTop + ((basePct - 16) / 84) * (100 - zeroTop)).toFixed(1));
  const midPos = Math.round(safeTop / 2);
  const ticks: { db: number; label: string; topPct: number }[] = [
    { db: safeTop, label: `+${safeTop}`, topPct: 0 },
  ];
  if (safeTop >= 15 && midPos >= 4 && midPos <= safeTop - 3) {
    ticks.push({
      db: midPos,
      label: `+${midPos}`,
      topPct: Number((((safeTop - midPos) / safeTop) * zeroTop).toFixed(1)),
    });
  }
  ticks.push(
    { db: 0, label: "0", topPct: zeroTop },
    { db: -6, label: "-6", topPct: scaleNeg(31) },
    { db: -12, label: "-12", topPct: scaleNeg(45) },
    { db: -20, label: "-20", topPct: scaleNeg(59) },
    { db: -30, label: "-30", topPct: scaleNeg(73) },
    { db: -50, label: "-50", topPct: scaleNeg(86) },
    { db: -60, label: "-∞", topPct: 100 },
  );
  return ticks;
}

/** Map dB (-60..topDb) onto CapCut vertical meter top percentage (0% at topDb .. 100% at -60 dB). */
export function dbToMeterTopPercent(db: number, topDb = 6): number {
  const ticks = buildMeterTicks(topDb);
  const safeTop = ticks[0].db;
  const clamped = limit(db, -60, safeTop);
  for (let i = 0; i < ticks.length - 1; i++) {
    const hi = ticks[i];
    const lo = ticks[i + 1];
    if (clamped >= lo.db) {
      const ratio = (hi.db - clamped) / Math.max(0.001, hi.db - lo.db);
      return Number((hi.topPct + ratio * (lo.topPct - hi.topPct)).toFixed(2));
    }
  }
  return 100;
}

const LED_THRESHOLDS_DB = [-36, -24, -18, -12, -6, -1];

/** Transport bar vertical segmented LED stereo meter button matching CapCut's transport meter. */
export function AudioBalanceMeter({
  meterDb,
  meterSource = "live",
  dockOpen,
  onToggleDock,
  hasActiveTarget,
  locked,
}: {
  meterDb: [number, number];
  meterSource?: MeterSourceKind;
  pan?: number;
  masterGain?: number;
  dockOpen?: boolean;
  onToggleDock?: () => void;
  hasActiveTarget?: boolean;
  locked?: boolean;
}) {
  const [rawLeftDb, rawRightDb] = meterDb;
  const leftDb = limit(rawLeftDb <= -59.5 ? -60 : rawLeftDb, -60, 36);
  const rightDb = limit(rawRightDb <= -59.5 ? -60 : rawRightDb, -60, 36);

  const renderLedColumn = (channelDb: number) => (
    <span className="lr-led-col">
      {[...LED_THRESHOLDS_DB].reverse().map((threshold, idx) => {
        const lit = channelDb >= threshold;
        const zone = idx === 0 ? "peak" : idx === 1 ? "warn" : "norm";
        return <i key={threshold} className={`lr-led-seg is-${zone}${lit ? " is-lit" : ""}`} />;
      })}
    </span>
  );

  const sourceHint = meterSource === "estimated" ? " (Est. mono)" : "";
  return (
    <div className="lr-balance-anchor">
      <button
        type="button"
        className={`lr-meter-button${dockOpen ? " is-open" : ""}`}
        aria-expanded={Boolean(dockOpen)}
        aria-pressed={Boolean(dockOpen)}
        aria-label={`Audio meter · L ${leftDb <= -59.5 ? "-inf" : leftDb.toFixed(1)} dB, R ${rightDb <= -59.5 ? "-inf" : rightDb.toFixed(1)} dB${sourceHint}${hasActiveTarget && locked ? " (Locked)" : ""}`}
        title={dockOpen ? "Hide timeline L/R audio meter" : "Show timeline L/R audio meter"}
        onClick={() => onToggleDock?.()}
      >
        {renderLedColumn(leftDb)}
        {renderLedColumn(rightDb)}
      </button>
    </div>
  );
}

/** CapCut-style docked vertical Left/Right dB meter beside the timeline with peak hold and L/R balance. */
export function TimelineAudioMeterDock({
  meterDb,
  meterSource = "live",
  pan,
  masterGain,
  monitorChannel,
  onChangePan,
  onChangeMasterGain,
  onChangeChannel,
  hasActiveTarget,
  locked,
  onClose,
}: {
  meterDb: [number, number];
  meterSource?: MeterSourceKind;
  pan: number;
  masterGain: number;
  monitorChannel?: AudioStrip["channel"];
  onChangePan: (nextPan: number) => void;
  onChangeMasterGain: (nextGain: number) => void;
  onChangeChannel?: (nextChannel?: AudioStrip["channel"]) => void;
  hasActiveTarget?: boolean;
  locked?: boolean;
  onClose?: () => void;
}) {
  const [balanceMenuOpen, setBalanceMenuOpen] = useState(false);
  const [peakHold, setPeakHold] = useState<[number, number]>([-60, -60]);
  const lastPeakAt = useRef<[number, number]>([0, 0]);
  const controlsDisabled = Boolean(hasActiveTarget && locked);

  // Display measured post-mix program L/R output directly without re-applying gain/pan
  const [rawLeftDb, rawRightDb] = meterDb;
  const channelL = limit(rawLeftDb <= -59.5 ? -60 : rawLeftDb, -60, 36);
  const channelR = limit(rawRightDb <= -59.5 ? -60 : rawRightDb, -60, 36);

  useEffect(() => {
    const now = Date.now();
    setPeakHold((prev) => {
      const nextL = channelL >= prev[0] || now - lastPeakAt.current[0] > 950
        ? (lastPeakAt.current[0] = now, channelL)
        : prev[0];
      const nextR = channelR >= prev[1] || now - lastPeakAt.current[1] > 950
        ? (lastPeakAt.current[1] = now, channelR)
        : prev[1];
      return nextL === prev[0] && nextR === prev[1] ? prev : [nextL, nextR];
    });
  }, [channelL, channelR]);

  const meterTopDb = computeAutoMeterCeiling(Math.max(channelL, channelR, peakHold[0], peakHold[1]));
  const meterTicks = buildMeterTicks(meterTopDb);
  const formatReadout = (db: number) => {
    if (db <= -59.5) return "-∞";
    const rounded = Number(db.toFixed(1));
    return rounded > 0 ? `+${rounded.toFixed(1)}` : rounded.toFixed(1);
  };
  const leftFillTop = dbToMeterTopPercent(channelL, meterTopDb);
  const rightFillTop = dbToMeterTopPercent(channelR, meterTopDb);
  const leftHoldTop = dbToMeterTopPercent(peakHold[0], meterTopDb);
  const rightHoldTop = dbToMeterTopPercent(peakHold[1], meterTopDb);
  const delta = Number((channelR - channelL).toFixed(1));

  function equalizeChannels() {
    if (controlsDisabled) return;
    if (Math.abs(delta) < 0.2) {
      onChangePan(0);
      return;
    }
    const rawShift = Math.round(limit(-delta * 4, -100, 100));
    onChangePan(limit(pan + rawShift, -100, 100));
  }

  return (
    <aside
      className="timeline-meter-dock"
      aria-label="Left and right channel dB meter"
      data-meter-source={meterSource}
      data-meter-ceiling={meterTopDb}
    >
      <div className="timeline-meter-top">
        <span className="timeline-meter-target" title={controlsDisabled ? "Track locked" : hasActiveTarget ? "Selected clip L/R" : "Master L/R"}>
          {controlsDisabled ? <Lock size={10} /> : null}
          {hasActiveTarget ? (controlsDisabled ? "Locked" : "Clip") : "Master"}
        </span>
        <div className="timeline-meter-top-actions">
          <button
            type="button"
            className={`timeline-meter-icon-btn${balanceMenuOpen ? " is-active" : ""}`}
            aria-label="Adjust L/R balance and channel dB"
            aria-expanded={balanceMenuOpen}
            title="L/R channel balance & equalize"
            onClick={() => setBalanceMenuOpen((v) => !v)}
          >
            <SlidersHorizontal size={11} />
          </button>
          {onClose && (
            <button
              type="button"
              className="timeline-meter-icon-btn"
              aria-label="Close audio meter dock"
              title="Close meter"
              onClick={onClose}
            >
              <X size={11} />
            </button>
          )}
        </div>
      </div>

      <div className="timeline-meter-readouts">
        <span
          className={`timeline-meter-source${meterSource === "estimated" ? " is-estimated" : ""}`}
          title={
            meterSource === "estimated"
              ? "Estimated post-mix mono level from clip waveform"
              : "Measured post-mix program output (dBFS)"
          }
        >
          {meterSource === "estimated" ? "Est." : "dBFS"}
        </span>
        <output aria-label="Left peak dBFS">{formatReadout(peakHold[0])}</output>
        <output aria-label="Right peak dBFS">{formatReadout(peakHold[1])}</output>
      </div>

      <div
        className="timeline-meter-stage"
        onClick={() => setPeakHold([channelL, channelR])}
        title={`Program dBFS · auto range ${meterTopDb > 6 ? `up to +${meterTopDb} dB` : "to +6 dB"} · click to reset peak hold`}
      >
        <div className="timeline-meter-axis" aria-hidden="true">
          {meterTicks.map((tick) => (
            <span key={tick.label} style={{ top: `${tick.topPct}%` }}>
              {tick.label}
            </span>
          ))}
        </div>
        {[
          { ch: "L", fillTop: leftFillTop, holdTop: leftHoldTop, db: channelL },
          { ch: "R", fillTop: rightFillTop, holdTop: rightHoldTop, db: channelR },
        ].map((col) => (
          <div
            key={col.ch}
            className="timeline-meter-well"
            role="meter"
            aria-label={`${col.ch} channel level`}
            aria-valuemin={-60}
            aria-valuemax={meterTopDb}
            aria-valuenow={Math.round(col.db)}
          >
            {meterTicks.map((tick) => (
              <span key={tick.label} className="timeline-meter-gridline" style={{ top: `${tick.topPct}%` }} />
            ))}
            <div
              className="timeline-meter-fill"
              style={{ height: `${Math.max(0, 100 - col.fillTop)}%` }}
            />
            {peakHold[col.ch === "L" ? 0 : 1] > -59.5 && (
              <span className="timeline-meter-peak-line" style={{ top: `${col.holdTop}%` }} />
            )}
          </div>
        ))}
      </div>

      <div className="timeline-meter-footer">
        <div className="timeline-meter-col-labels">
          <span className="timeline-meter-axis-spacer" />
          <span>L</span>
          <span>R</span>
        </div>
        <div className="timeline-meter-quick-bal">
          <input
            aria-label="Stereo L/R balance"
            type="range"
            min={-100}
            max={100}
            step={1}
            disabled={controlsDisabled}
            value={pan}
            onChange={(e) => onChangePan(e.currentTarget.valueAsNumber)}
            title={controlsDisabled ? "Track is locked" : `L/R Balance: ${pan === 0 ? "Center" : pan < 0 ? `L${Math.abs(pan)}` : `R${pan}`}`}
          />
          <button
            type="button"
            className="timeline-meter-eq-btn"
            disabled={controlsDisabled}
            onClick={equalizeChannels}
            title="Equalize L/R dB"
            aria-label="Equalize L/R dB"
          >
            <Equal size={11} />
          </button>
        </div>
      </div>

      {balanceMenuOpen && (
        <div className="lr-balance-popover in-timeline-dock" role="dialog" aria-label="Left and right channel balance">
          <div className="lr-balance-head">
            <strong><Volume2 size={13} /> {hasActiveTarget ? "Clip" : "Master"} L / R dB Balance</strong>
            <span className="lr-balance-badge">
              {controlsDisabled
                ? "Locked track"
                : Math.abs(delta) <= 0.3
                  ? "Balanced"
                  : delta > 0
                    ? `R +${delta.toFixed(1)} dB`
                    : `L +${Math.abs(delta).toFixed(1)} dB`}
            </span>
          </div>
          <label className="field lr-slider-field">
            <span>{hasActiveTarget ? "Clip dB" : "Master dB"}</span>
            <div className="slider-control-pack">
              <input
                aria-label="Master gain dB"
                type="range"
                min={-30}
                max={6}
                step={0.5}
                disabled={controlsDisabled}
                value={gainPercentToDb(masterGain)}
                onChange={(e) => onChangeMasterGain(dbToGainPercent(e.currentTarget.valueAsNumber))}
              />
              <output>{gainPercentToDb(masterGain).toFixed(1)} dB</output>
            </div>
          </label>
          {hasActiveTarget && onChangeChannel && (
            <div className="lr-audition-row" role="group" aria-label="Channel audition">
              {(["stereo", "left", "right"] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  disabled={controlsDisabled}
                  aria-pressed={(monitorChannel ?? "stereo") === ch}
                  onClick={() => onChangeChannel(ch === "stereo" ? undefined : ch)}
                >
                  {ch === "stereo" ? "Stereo" : ch === "left" ? "Listen L" : "Listen R"}
                </button>
              ))}
            </div>
          )}
          <div className="lr-balance-actions">
            <button type="button" disabled={controlsDisabled} onClick={equalizeChannels}>
              <Equal size={13} /> Equalize L/R dB
            </button>
            <button type="button" disabled={controlsDisabled} onClick={() => onChangePan(0)}>
              Center (0)
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}

/** Dedicated Audio Editing Studio panel rendered in Audio workspace mode. */
export function AudioStudioPanel({
  project,
  selectedClip,
  meterDb,
  disabled,
  duration,
  ignoreClick,
  changeTrack,
  changeMix,
  openMixer,
  openVoiceOver,
  addSound,
  dragSound,
  onSelectClip,
}: {
  project: Project;
  selectedClip?: Clip;
  meterDb: [number, number];
  disabled: boolean;
  duration: number;
  ignoreClick: () => boolean;
  changeTrack: (id: string, patch: Partial<Track>) => void;
  changeMix: (next: AudioMix) => void;
  openMixer: () => void;
  openVoiceOver: () => void;
  addSound: (sound: Sound, seconds?: number) => void;
  dragSound: (event: React.PointerEvent<HTMLButtonElement>, sound: Sound) => void;
  onSelectClip: (clip: Clip) => void;
}) {
  const [section, setSection] = useState<"mix" | "sfx">("mix");
  const audioTracks = project.tracks.filter((t) => t.kind === "audio" || t.kind === "video");
  const audioClips = project.clips.filter((c) => {
    const t = project.tracks.find((tr) => tr.id === c.trackId);
    const a = c.assetId ? project.assets.find((item) => item.id === c.assetId) : undefined;
    return t?.kind === "audio" || Boolean(a?.audio);
  });
  const master = project.audioMix?.master ?? { gain: 100, pan: 0 };
  const readout = channelDbReadout(Math.pow(10, meterDb[0] / 20), Math.pow(10, meterDb[1] / 20));

  return (
    <div className="audio-studio-sidebar">
      <div className="audio-studio-tabs" role="tablist" aria-label="Audio workspace sections">
        <button type="button" role="tab" aria-selected={section === "mix"} className={section === "mix" ? "is-active" : ""} onClick={() => setSection("mix")}>
          <SlidersHorizontal size={13} /> Track Mix &amp; L/R
        </button>
        <button type="button" role="tab" aria-selected={section === "sfx"} className={section === "sfx" ? "is-active" : ""} onClick={() => setSection("sfx")}>
          <Music2 size={13} /> Sound FX &amp; Takes
        </button>
      </div>

      {section === "sfx" ? (
        <div className="audio-studio-sfx">
          <div className="audio-studio-quick-bar">
            <button type="button" className="primary wide" onClick={openVoiceOver}>
              <Mic size={14} /> Open voice recorder
            </button>
          </div>
          <StockAudioPanel disabled={disabled} duration={duration} ignoreClick={ignoreClick} add={addSound} drag={dragSound} />
        </div>
      ) : (
        <div className="audio-studio-body">
          <div className="audio-studio-card">
            <div className="section-label">
              Master Output ({readout.leftDb.toFixed(0)} / {readout.rightDb.toFixed(0)} dB)
              <button type="button" className="compact-link-btn" onClick={openMixer}>
                <AudioWaveform size={12} /> Full Mixer
              </button>
            </div>
            <label className="field slider-field">
              <span>Gain (dB)</span>
              <div className="slider-control-pack">
                <input
                  type="range"
                  min={-60}
                  max={6}
                  step={0.5}
                  value={gainPercentToDb(master.gain ?? 100)}
                  onChange={(e) => changeMix({ ...project.audioMix, master: { ...master, gain: dbToGainPercent(e.currentTarget.valueAsNumber) } })}
                />
                <output>{gainPercentToDb(master.gain ?? 100).toFixed(1)} dB</output>
              </div>
            </label>
            <label className="field slider-field">
              <span>L / R Pan</span>
              <div className="slider-control-pack">
                <input
                  type="range"
                  min={-100}
                  max={100}
                  step={1}
                  value={master.pan ?? 0}
                  onChange={(e) => changeMix({ ...project.audioMix, master: { ...master, pan: e.currentTarget.valueAsNumber } })}
                />
                <output>{master.pan ?? 0}</output>
              </div>
            </label>
            <div className="property-tools">
              <button type="button" className="wide" onClick={openVoiceOver}>
                <Mic size={13} /> Record Voice-over
              </button>
            </div>
          </div>

          <div className="section-label">Track Channels ({audioTracks.length})</div>
          <div className="audio-studio-tracks">
            {audioTracks.map((track) => {
              const strip = track.audioStrip ?? { gain: 100, pan: 0 };
              const db = gainPercentToDb(strip.gain ?? 100);
              return (
                <div key={track.id} className="audio-studio-track-card">
                  <div className="audio-studio-track-head">
                    <strong>{track.name}</strong>
                    <div className="audio-mixer-switches">
                      <button
                        type="button"
                        className="mixer-mute"
                        aria-pressed={track.muted}
                        onClick={() => changeTrack(track.id, { muted: !track.muted })}
                      >
                        M
                      </button>
                      {track.kind === "audio" && (
                        <button
                          type="button"
                          className="mixer-solo"
                          aria-pressed={!!track.solo}
                          onClick={() => changeTrack(track.id, { solo: !track.solo })}
                        >
                          S
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="slider-row">
                    <input
                      aria-label={`${track.name} gain dB`}
                      type="range"
                      min={-60}
                      max={6}
                      step={0.5}
                      value={db}
                      onChange={(e) => changeTrack(track.id, { audioStrip: { ...strip, gain: dbToGainPercent(e.currentTarget.valueAsNumber) } })}
                    />
                    <output>{db.toFixed(1)} dB</output>
                  </div>
                  <div className="audio-studio-track-sub">
                    <span>L/R {strip.pan ?? 0}</span>
                    <Select
                      aria-label={`${track.name} channel monitor`}
                      value={strip.channel ?? "stereo"}
                      onChange={(val) => changeTrack(track.id, { audioStrip: { ...strip, channel: val === "stereo" ? undefined : val as AudioStrip["channel"] } })}
                    >
                      <option value="stereo">Stereo</option>
                      <option value="left">Left ch</option>
                      <option value="right">Right ch</option>
                    </Select>
                  </div>
                </div>
              );
            })}
          </div>

          {audioClips.length > 0 && (
            <>
              <div className="section-label">Audio Clips ({audioClips.length})</div>
              <div className="audio-studio-clip-list">
                {audioClips.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={item.id === selectedClip?.id ? "is-active" : ""}
                    onClick={() => onSelectClip(item)}
                  >
                    <span>{item.label}</span>
                    <small>{gainPercentToDb(item.volume).toFixed(1)} dB</small>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
