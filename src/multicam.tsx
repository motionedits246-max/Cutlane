import { useEffect, useRef, useState } from "react";
import * as io from "./desktop";
import { clamp, createTrack, endOf, newClip, roundTime, sliceClip, timecode, uid, type Asset, type Clip, type Multicam, type Project, type Track } from "./model";
import { Select } from "./select";
import { sourceVoiceEnergy } from "./timeline-signal";

export function timecodeSeconds(value: string, rate: number) {
  const match = /^(\d{2}):([0-5]\d):([0-5]\d)([:;])(\d{2,3})$/.exec(value);
  if (!match || !Number.isFinite(rate) || rate <= 0) return undefined;
  const hours = Number(match[1]), minutes = Number(match[2]), seconds = Number(match[3]), frame = Number(match[5]);
  const nominal = Math.round(rate);
  if (hours > 23 || frame >= nominal) return undefined;
  const drop = match[4] === ";" ? Math.round(nominal / 15) : 0;
  if (drop && (Math.abs(rate - nominal * 1000 / 1001) > 0.02 ||
      (nominal !== 30 && nominal !== 60) || (minutes % 10 !== 0 && seconds === 0 && frame < drop))) return undefined;
  const totalMinutes = hours * 60 + minutes;
  return (((totalMinutes * 60 + seconds) * nominal + frame) - drop * (totalMinutes - Math.floor(totalMinutes / 10))) / rate;
}

export function multicamCompound(item: Clip, settings: Multicam): Clip {
  if (!item.compound) return item;
  const { tracks, duration } = item.compound;
  const clips = settings.cuts.flatMap(({ at, angle }, i) => {
    const source = settings.angles[angle]?.clip;
    const to = settings.cuts[i + 1]?.at ?? duration;
    if (!source || to <= at) return [];
    return [{ ...sliceClip(source, at, to - at), id: `${item.id}-camera-${i}`,
      trackId: tracks[0].id, start: at, volume: settings.audio === "follow" ? source.volume : 0 }];
  });
  if (settings.audio !== "follow") {
    const source = settings.angles[settings.audio]?.clip;
    if (source) clips.push({ ...source, id: `${item.id}-sound`, trackId: tracks[1].id, start: 0 });
  }
  return { ...item, multicam: settings, compound: { duration, tracks, clips } };
}

export function buildMulticam(inputs: Clip[], offsets: number[], lane: Track, fps: number): Clip {
  if (inputs.length < 2 || inputs.length > 25 || inputs.length !== offsets.length ||
      offsets.some((offset) => !Number.isFinite(offset))) throw new Error("Choose 2 to 25 valid camera angles.");
  const intersection = Math.max(...offsets);
  const last = Math.min(...inputs.map((clip, index) => offsets[index] + clip.length));
  const length = Math.floor((last - intersection) * fps + .00001) / fps;
  if (length < 1 / fps) throw new Error("The synchronized cameras have no common picture range.");
  const tracks = [{ ...createTrack("video"), name: "Active camera" }, { ...createTrack("audio"), name: "Locked camera audio" }];
  const angles = inputs.map((clip, index) => ({ name: clip.label, clip: {
    ...sliceClip(clip, intersection - offsets[index], length), id: uid(), start: 0, length,
    transition: undefined, linkId: undefined,
  } }));
  const item = {
    ...newClip(lane, Math.max(0, roundTime(inputs[0].start + intersection - offsets[0], fps))), label: "Multicam",
    length, compound: { duration: length, tracks, clips: [] },
  };
  return multicamCompound(item, { angles, cuts: [{ at: 0, angle: 0 }], audio: "follow" });
}

export function switchMulticam(item: Clip, time: number, angle: number, fps: number, replace: boolean): Clip {
  const state = item.multicam;
  const duration = item.compound?.duration;
  if (!state || !duration || !state.angles[angle]) return item;
  const at = clamp(roundTime(item.source + time - item.start, fps), 0, duration - 1 / fps);
  const index = activeAngleIndex(state, at);
  const key = replace ? state.cuts[Math.max(0, index)].at : at;
  const cuts = [...state.cuts.filter((cut) => Math.abs(cut.at - key) > .00001), { at: key, angle }]
    .sort((a, b) => a.at - b.at);
  return multicamCompound(item, { ...state, cuts });
}

export function activeSpeakerCuts(project: Project, item: Clip) {
  const settings = item.multicam;
  const duration = item.compound?.duration;
  if (!settings || !duration || duration > 7200) return;
  const byId = new Map(project.assets.map((asset) => [asset.id, asset]));
  const angles = settings.angles.flatMap(({ clip }, index) => {
    const asset = byId.get(clip.assetId ?? "");
    return asset?.audio && (asset.signal || asset.peaks?.length) ? [{ asset, clip, index }] : [];
  });
  if (new Set(angles.map((angle) => angle.asset.path)).size < 2) return;
  const energy = angles.map(({ asset, clip, index }) => ({
    index,
    sample: (at: number) => [0, .1, .2].reduce((total, shift) =>
      total + sourceVoiceEnergy(asset, clip.source + (at + shift) * clip.rate), 0) / 3,
  }));
  const cuts: Multicam["cuts"] = [{ at: 0, angle: settings.cuts[0]?.angle ?? angles[0].index }];
  let candidate = -1;
  let began = 0;
  let last = -Infinity;
  for (let step = 0; step / 5 < duration - .35; step++) {
    const at = step / 5;
    let strongest = -1, maximum = 0, second = 0;
    for (const source of energy) {
      const score = source.sample(at);
      if (score > maximum) {
        second = maximum;
        maximum = score;
        strongest = source.index;
      } else second = Math.max(second, score);
    }
    if (maximum < .055 || maximum < second * 1.32) {
      candidate = -1;
      continue;
    }
    if (strongest !== candidate) {
      candidate = strongest;
      began = at;
    }
    if (at - began < .4 - .000001 || began - last < .9 || cuts.at(-1)?.angle === candidate) continue;
    if (began < .2 && cuts.length === 1) cuts[0].angle = candidate;
    else cuts.push({ at: roundTime(began, project.fps), angle: candidate });
    last = began;
  }
  return cuts;
}

function activeAngleIndex(state: Multicam, at: number) {
  let index = state.cuts.length - 1;
  while (index > 0 && state.cuts[index].at > at + .00001) index--;
  return index;
}

export function MulticamSetup({ project, clips, done }: {
  project: Project; clips: Clip[]; done: (offsets: number[]) => void;
}) {
  const [method, setMethod] = useState("timeline");
  const [points, setPoints] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]));
  async function prepare() {
    setBusy(true);
    setError("");
    try {
      const source = (clip: Clip) => {
        const asset = assets.get(clip.assetId ?? "");
        if (!asset?.audio || clip.rate !== 1 || !io.desktop) throw new Error("Waveform sync needs desktop footage with audio at its original speed.");
        return { path: asset.path, start: clip.source, duration: clip.length };
      };
      const offsets = [];
      for (const clip of clips) {
        const asset = assets.get(clip.assetId ?? "");
        let offset = clip.start;
        if (method === "timecode") {
          const stamp = asset?.sourceTimecode && timecodeSeconds(asset.sourceTimecode, asset.fps ?? project.fps);
          if (typeof stamp !== "number") throw new Error(`${clip.label} has no valid camera timecode.`);
          offset = stamp + clip.source;
        } else if (method === "marker") {
          const marker = points[clip.id] ?? 0;
          if (!Number.isFinite(marker) || marker < 0 || marker >= clip.length)
            throw new Error(`Set a marker time inside ${clip.label}.`);
          offset = -marker;
        } else if (method === "waveform") {
          offset = clip === clips[0] ? 0 : (await io.alignAudio(source(clips[0]), source(clip))).offset;
        }
        offsets.push(offset);
      }
      const origin = offsets[0];
      done(offsets.map((value) => value - origin));
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  }
  return <div className="editor-form">
    <label className="field"><span>Synchronize by</span><Select value={method} onChange={setMethod}>
      <option value="timeline">Current timeline positions</option><option value="marker">Match markers inside each angle</option>
      <option value="timecode">Camera timecode</option>{io.desktop && <option value="waveform">Audio waveform</option>}
    </Select></label>
    {clips.map((clip) => <label className="field" key={clip.id}><span>{clip.label}</span>
      {method === "marker" ? <input type="number" aria-label={`Marker inside ${clip.label} in seconds`} min={0} max={clip.length}
        step={1 / project.fps} value={points[clip.id] ?? 0} onChange={(event) =>
          setPoints({ ...points, [clip.id]: event.target.valueAsNumber })} /> : <small>{timecode(clip.start, project.fps)}</small>}
    </label>)}
    {error && <p role="alert" className="error">{error}</p>}
    <button className="primary" type="button" disabled={busy} onClick={() => void prepare()}>{busy ? "Synchronizing…" : "Create multicam"}</button>
  </div>;
}

function AnglePreview({ asset, at, label }: { asset?: Asset; at: number; label: string }) {
  const player = useRef<HTMLVideoElement>(null);
  const src = io.mediaUrl(asset?.proxy ?? asset?.optimized ?? asset?.path);
  const sample = Math.floor(at * 6) / 6;
  useEffect(() => {
    const video = player.current;
    if (video && video.readyState > 0 && Math.abs(video.currentTime - sample) > .09) video.currentTime = sample;
  }, [sample, src]);
  return src ? <video ref={player} src={src} muted preload="metadata" aria-label={label}
    onLoadedMetadata={(event) => { event.currentTarget.currentTime = sample; }} /> : null;
}

export function MulticamMonitor({ item, project, time, playing, toggle, change }: {
  item: Clip; project: Project; time: number; playing: boolean; toggle: () => void; change: (next: Clip) => void;
}) {
  const settings = item.multicam!;
  const [replace, setReplace] = useState(false);
  const [speakerCuts, setSpeakerCuts] = useState<Multicam["cuts"]>();
  const [speakerNotice, setSpeakerNotice] = useState("");
  const at = clamp(item.source + time - item.start, item.source, item.source + item.length - 1 / project.fps);
  const activeCut = activeAngleIndex(settings, at);
  const current = settings.cuts[activeCut]?.angle ?? 0;
  const enter = (angle: number) => change(switchMulticam(item, time, angle, project.fps, replace));
  return <div className="editor-form" tabIndex={0} aria-label="Multicam controls" onKeyDown={(event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.altKey || event.ctrlKey || event.metaKey) return;
    const angle = Number(event.key) - 1;
    if (/^[1-9]$/.test(event.key) && settings.angles[angle]) { event.preventDefault(); enter(angle); }
  }}>
    <div className="property-tools">
      <button type="button" onClick={toggle}>{playing ? "Pause multicam" : "Play multicam"}</button>
      <label className="field-check"><input type="checkbox" checked={replace} onChange={(event) => setReplace(event.target.checked)} /> Override current shot</label>
      <button type="button" disabled={activeCut === 0} onClick={() => change(multicamCompound(item, {
        ...settings, cuts: settings.cuts.filter((_, index) => index !== activeCut),
      }))}>Remove active cut</button>
      <Select aria-label="Multicam audio" value={String(settings.audio)} onChange={(value) =>
        change(multicamCompound(item, { ...settings, audio: value === "follow" ? "follow" : Number(value) }))}>
        <option value="follow">Audio follows picture</option>
        {settings.angles.map(({ name }, i) => <option key={i} value={i}>Lock audio to {name}</option>)}
      </Select>
    </div>
    <div className="property-tools">
      <button type="button" onClick={() => {
        const proposed = activeSpeakerCuts(project, item);
        setSpeakerCuts(proposed);
        setSpeakerNotice(proposed ? `${proposed.length} camera shots suggested from recorded voice levels.`
          : "Speaker switching needs separate microphone audio on at least two synchronized camera angles.");
      }}>Suggest active-speaker cuts</button>
      {speakerCuts && <button type="button" onClick={() => {
        change(multicamCompound(item, { ...settings, cuts: speakerCuts }));
        setSpeakerCuts(undefined);
        setSpeakerNotice("");
      }}>Replace cuts with speaker switches</button>}
    </div>
    {speakerNotice && <p role="status">{speakerNotice}</p>}
    {speakerCuts && <ul>
      {speakerCuts.slice(0, 30).map((cut) => <li key={cut.at}>
        {timecode(cut.at, project.fps)} · {settings.angles[cut.angle]?.name}
      </li>)}
    </ul>}
    <div className="multicam-grid">
      {settings.angles.map(({ name, clip }, index) => <button type="button" aria-pressed={index === current}
        key={index} onClick={() => enter(index)}>
        <AnglePreview asset={project.assets.find((asset) => asset.id === clip.assetId)} at={clip.source + at * clip.rate} label={name} />
        <span>{index + 1}. {name}</span>
      </button>)}
    </div>
    <p className="minor-copy">{settings.cuts.length} cuts · {timecode(at - item.source, project.fps)} · Keys 1–9 select the first nine cameras.</p>
  </div>;
}
