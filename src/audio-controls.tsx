import { useState } from "react";
import { audioPresets, type AudioFx, type AudioMix, type AudioStrip, type LoudnessReport } from "./audio-mix";
import { audioRoles, timecode, type AudioRole, type Track } from "./model";
import { Select } from "./select";

function NumberField({ label, value, min, max, step = 1, change }: {
  label: string; value: number; min: number; max: number; step?: number; change: (value: number) => void;
}) {
  return <label className="field"><span>{label}</span>
    <input type="number" key={value} defaultValue={value} min={min} max={max} step={step}
      onBlur={(event) => {
        const input = event.currentTarget, next = input.valueAsNumber;
        const safe = Number.isFinite(next) ? Math.max(min, Math.min(max, next)) : value;
        input.value = String(safe);
        if (safe !== value) change(safe);
      }}
      onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
  </label>;
}

const effects = [
  { field: "voiceFix", label: "Voice cleanup strength (%)", min: 0, max: 100, value: 65 },
  { field: "eqDb", label: "Parametric EQ gain (dB)", min: -24, max: 24, value: 3, step: .5 },
  { field: "eqHz", label: "EQ frequency (Hz)", min: 20, max: 18000, value: 1000, requires: "eqDb" },
  { field: "eqQ", label: "EQ bandwidth Q", min: .1, max: 12, value: 1, step: .1, requires: "eqDb" },
  { field: "compressorDb", label: "Compressor threshold (dBFS)", min: -60, max: 0, value: -18 },
  { field: "ratio", label: "Compressor ratio", min: 1, max: 20, value: 3, step: .5, requires: "compressorDb" },
  { field: "limiterDb", label: "Limiter ceiling (dBFS)", min: -24, max: 0, value: -1 },
  { field: "gateDb", label: "Gate threshold (dBFS)", min: -60, max: 0, value: -42 },
  { field: "deEss", label: "De-essing strength (%)", min: 0, max: 100, value: 50 },
  { field: "denoise", label: "Spectral noise reduction (dB)", min: 0, max: 30, value: 10 },
  { field: "roomReduction", label: "Room tail reduction (%)", min: 0, max: 100, value: 55 },
] as const satisfies readonly { field: keyof AudioFx; label: string; min: number; max: number; value: number; step?: number; requires?: keyof AudioFx }[];

export function StripControls({ strip = {}, change, channels = false, label = "" }: {
  strip?: AudioStrip; change: (strip: AudioStrip) => void; channels?: boolean; label?: string;
}) {
  const fx = strip.fx ?? {};
  const patchFx = (patch: Partial<AudioFx>) => change({ ...strip, fx: { ...fx, ...patch } });
  return <>
    <label className="field mixer-slider-field">
      <span>{label ? "Volume" : "Fader"}</span>
      <div className="slider-row">
        <input aria-label={`${label}Fader`} type="range" min={0} max={200} value={strip.gain ?? 100}
          onChange={(event) => change({ ...strip, gain: event.currentTarget.valueAsNumber })} />
        <output>{strip.gain ?? 100}%</output>
      </div>
    </label>
    <NumberField label="Stereo pan" value={strip.pan ?? 0} min={-100} max={100} change={(pan) => change({ ...strip, pan })} />
    {channels && <label className="field"><span>Input channels</span>
      <Select aria-label="Input channels" value={strip.channel ?? ""} onChange={(value) => change({ ...strip, channel: value as AudioStrip["channel"] || undefined })}>
        <option value="">Automatic</option>
        <option value="mono">Mono mix to both ears</option>
        <option value="left">Left channel to both ears</option>
        <option value="right">Right channel to both ears</option>
      </Select>
    </label>}
    {channels && <label className="field"><span>5.1 output assignment</span>
      <Select aria-label="5.1 output assignment" value={strip.surround ?? ""} onChange={(value) =>
        change({ ...strip, surround: value as AudioStrip["surround"] || undefined })}>
        <option value="">Automatic</option>
        <option value="front">Front left and right</option>
        <option value="center">Center</option>
        <option value="rear">Rear left and right</option>
        <option value="lfe">LFE</option>
      </Select>
    </label>}
    <details className="audio-strip-effects">
      <summary>Processing</summary>
      <button type="button" onClick={() => patchFx({ voiceFix: 65 })}>Fix voice</button>
      <label className="field"><span>Audio preset</span>
        <Select aria-label="Audio preset" value={fx.preset ?? ""} onChange={(value) => patchFx({ preset: value as AudioFx["preset"] || undefined })}>
          <option value="">None</option>
          {Object.entries(audioPresets).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </Select>
      </label>
      {effects.map((entry) => {
        const dependent = "requires" in entry;
        const { field, label: name, value, min, max } = entry;
        if (dependent && fx[entry.requires] === undefined) return null;
        const enabled = fx[field] !== undefined;
        return <div key={field} className="audio-effect-control">
          {!dependent && <label className="field-check">
            <input type="checkbox" checked={enabled} onChange={(event) => patchFx({ [field]: event.target.checked ? value : undefined })} /> {name}
          </label>}
          {(enabled || dependent) && <NumberField label={name} min={min} max={max} step={"step" in entry ? entry.step : undefined}
            value={fx[field] ?? value} change={(input) => patchFx({ [field]: input })} />}
        </div>;
      })}
      <label className="field"><span>Mains hum</span>
        <Select aria-label="Mains hum" value={String(fx.hum ?? "")} onChange={(value) => patchFx({ hum: value ? Number(value) as 50 | 60 : undefined })}>
          <option value="">Off</option><option value="50">50 Hz</option><option value="60">60 Hz</option>
        </Select>
      </label>
      <label className="field-check"><input type="checkbox" checked={!!fx.declick} onChange={(event) => patchFx({ declick: event.target.checked })} /> Remove clicks</label>
    </details>
  </>;
}

export function AudioMixer({ tracks, mix = {}, changeMix, changeTrack, measure, measuring, report, notice, fps }: {
  tracks: Track[];
  mix?: AudioMix;
  changeMix: (value: AudioMix) => void;
  changeTrack: (id: string, patch: Partial<Track>) => void;
  measure?: () => void;
  measuring: boolean;
  report?: LoudnessReport;
  notice?: string;
  fps: number;
}) {
  const [role, setRole] = useState<AudioRole>("dialogue");
  const [sampleIndex, setSampleIndex] = useState(0);
  const roles = Object.entries(audioRoles) as [AudioRole, string][];
  const samples = report?.samples ?? [];
  const sample = samples[Math.min(sampleIndex, samples.length - 1)];
  return <div className="editor-form audio-mixer">
    <div className="audio-mixer-tracks" aria-label="Audio tracks">
      {tracks.map((track) => (
        <div key={track.id} className={`mixer-channel-card${track.locked ? " is-locked" : ""}`} aria-disabled={track.locked}>
          <div className="mixer-channel-head">
            <strong title={track.name}>{track.name}</strong>
            <div className="audio-mixer-switches">
              <button
                type="button"
                className="mixer-mute"
                title="Mute track"
                aria-label={`Mute ${track.name}`}
                aria-pressed={track.muted}
                disabled={track.locked}
                onClick={() => changeTrack(track.id, { muted: !track.muted })}
              >
                M
              </button>
              {track.kind === "audio" && (
                <button
                  type="button"
                  className="mixer-solo"
                  title="Solo track"
                  aria-label={`Solo ${track.name}`}
                  aria-pressed={!!track.solo}
                  disabled={track.locked}
                  onClick={() => changeTrack(track.id, { solo: !track.solo })}
                >
                  S
                </button>
              )}
            </div>
          </div>
          <fieldset className="mixer-channel-fields" disabled={track.locked}>
            <StripControls label={`${track.name} `} strip={track.audioStrip} change={(audioStrip) => changeTrack(track.id, { audioStrip })} />
            <label className="field">
              <span>Role bus</span>
              <Select aria-label={`${track.name} audio bus`} value={track.audioRole ?? ""}
                onChange={(value) => changeTrack(track.id, { audioRole: value as AudioRole || undefined })}>
                <option value="">Unassigned</option>
                {roles.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </Select>
            </label>
          </fieldset>
        </div>
      ))}
    </div>
    <details className="audio-strip-effects">
      <summary>Role buses and master</summary>
      <Select aria-label="Role bus" value={role} onChange={(value) => setRole(value as AudioRole)}>
        {roles.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </Select>
      <StripControls label={`${audioRoles[role]} bus `} strip={mix.buses?.[role]}
        change={(settings) => changeMix({ ...mix, buses: { ...mix.buses, [role]: settings } })} key={role} />
      <StripControls label="Master " strip={mix.master} change={(master) => changeMix({ ...mix, master })} />
    </details>
    <details className="audio-strip-effects">
      <summary>Dialogue and music ducking</summary>
      <NumberField label="Maximum music reduction (dB)" value={mix.duckDepthDb ?? 0} min={0} max={30} change={(duckDepthDb) => changeMix({ ...mix, duckDepthDb })} />
      <NumberField label="Music recovery (ms)" value={mix.duckReleaseMs ?? 350} min={50} max={2500} step={25}
        change={(duckReleaseMs) => changeMix({ ...mix, duckReleaseMs })} />
      <p className="minor-copy">Assign dialogue and music roles to enable automatic ducking.</p>
    </details>
    <label className="field-check"><input type="checkbox" checked={!!mix.smoothEdges}
      onChange={(event) => changeMix({ ...mix, smoothEdges: event.target.checked })} /> Smooth audio cuts</label>
    {measure && <button type="button" className="primary" disabled={measuring} onClick={measure}>{measuring ? "Measuring…" : "Measure timeline loudness"}</button>}
    {report && <dl className="details" aria-label="Loudness measurements">
      {([["Integrated", report.integrated, "LUFS"], ["Momentary maximum", report.momentaryMax, "LUFS"],
        ["Short-term maximum", report.shortTermMax, "LUFS"], ["True peak", report.truePeak, "dBTP"]] as const).map(([name, value, unit]) =>
        <div key={name}><dt>{name}</dt><dd>{value == null ? "—" : `${value.toFixed(1)} ${unit}`}</dd></div>)}
    </dl>}
    {sample && <>
      <label className="field"><span>Loudness at {timecode(sample.at, fps)}</span>
        <input aria-label="Loudness sample time" type="range" min={0} max={samples.length - 1}
          value={Math.min(sampleIndex, samples.length - 1)} onChange={(event) => setSampleIndex(event.currentTarget.valueAsNumber)} />
      </label>
      <dl className="details" aria-label="Loudness at selected time">
        <div><dt>Momentary</dt><dd>{sample.momentary == null ? "—" : `${sample.momentary.toFixed(1)} LUFS`}</dd></div>
        <div><dt>Short-term</dt><dd>{sample.shortTerm == null ? "—" : `${sample.shortTerm.toFixed(1)} LUFS`}</dd></div>
      </dl>
    </>}
    {notice && <p className="error" role="alert">{notice}</p>}
  </div>;
}
