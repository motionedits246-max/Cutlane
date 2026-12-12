import { Mic, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AudioCardWavePreview } from "./audio-previewer";
import { mediaUrl } from "./desktop";
import { timecode, type Asset, type EditRange, type Track } from "./model";
import { Select } from "./select";

export type CaptureKind = NonNullable<Asset["recordingKind"]>;
export type CapturePlacement = { bin: boolean; trackId: string; start: number; punch?: EditRange };
type Phase = "idle" | "permission" | "ready" | "countdown" | "recording" | "saving";

type Session = {
  stream: MediaStream;
  meter?: AudioContext;
  gain?: GainNode;
  clock?: number;
  timer?: number;
  animation?: number;
  recorder?: MediaRecorder;
};

function release(session: Session | undefined) {
  if (!session) return;
  window.clearInterval(session.clock);
  window.clearTimeout(session.timer);
  if (session.animation !== undefined) cancelAnimationFrame(session.animation);
  if (session.recorder && session.recorder.state !== "inactive") {
    session.recorder.onstop = null;
    session.recorder.stop();
  }
  session.stream.getTracks().forEach((track) => track.stop());
  if (session.meter && session.meter.state !== "closed") void session.meter.close().catch(() => {});
}

export function VoiceOver({ tracks, start, fps, marked, takes, initial, save, place, rename, removeTake, pauseProgram, program }: {
  tracks: Track[];
  start: number;
  fps: number;
  marked?: EditRange;
  takes: Asset[];
  initial: CaptureKind;
  save: (recording: Blob, source: CaptureKind, destination: CapturePlacement) => Promise<void>;
  place: (take: Asset, destination: CapturePlacement) => void;
  rename: (id: string, name: string) => void;
  removeTake?: (id: string) => void;
  pauseProgram?: () => void;
  program: (range?: EditRange) => void;
}) {
  const [kind, setKind] = useState<CaptureKind>(initial);
  const [trackId, setTrackId] = useState("");
  const [destination, setDestination] = useState("timeline");
  const [punch, setPunch] = useState(false);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [tab, setTab] = useState<"capture" | "takes">("capture");
  const [phase, setPhase] = useState<Phase>("idle");
  const [remaining, setRemaining] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [stereoHistory, setStereoHistory] = useState<{ l: number; r: number }[]>(() =>
    Array.from({ length: 32 }, () => ({ l: 0, r: 0 })),
  );
  const [monitor, setMonitor] = useState(false);
  const [notice, setNotice] = useState("");
  const [stream, setStream] = useState<MediaStream>();
  const [selected, setSelected] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const session = useRef<Session>(undefined);
  const generation = useRef(0);
  const latestProgram = useRef(program);
  latestProgram.current = program;
  const punching = useRef(false);
  const busy = phase !== "idle" && phase !== "ready";
  const laneKind = kind === "microphone" ? "audio" : "video";
  const eligible = tracks.filter((track) => track.kind === laneKind);
  const target = eligible.find((track) => track.id === trackId);
  const punchRange = kind === "microphone" && destination === "timeline" && punch && target ? marked : undefined;
  const placement: CapturePlacement = { bin: destination === "bin", trackId: target?.id ?? "",
    start: punchRange?.start ?? start, punch: punchRange };
  const selectedTake = takes.find(({ id }) => id === selected) ?? takes.at(-1);

  useEffect(() => () => {
    generation.current++;
    release(session.current);
    if (punching.current) latestProgram.current();
  }, []);

  useEffect(() => {
    if (video.current) video.current.srcObject = stream ?? null;
  }, [stream, tab]);

  function reset() {
    generation.current++;
    release(session.current);
    session.current = undefined;
    setStream(undefined);
    setMonitor(false);
    setLevel(0);
    setStereoHistory(Array.from({ length: 32 }, () => ({ l: 0, r: 0 })));
    setPhase("idle");
    if (punching.current) {
      punching.current = false;
      latestProgram.current();
    }
  }

  async function arm() {
    setNotice("");
    setPhase("permission");
    const attempt = ++generation.current;
    try {
      if (!navigator.mediaDevices || typeof MediaRecorder === "undefined")
        throw new Error("This environment does not support media recording.");
      if (kind === "screen" && !navigator.mediaDevices.getDisplayMedia)
        throw new Error("Screen capture is unavailable in this Windows WebView.");
      const input = await (kind === "screen"
        ? navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 20, max: 30 } }, audio: includeAudio })
        : navigator.mediaDevices.getUserMedia(kind === "microphone" ? { audio: true } : {
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } }, audio: includeAudio,
          }));
      if (generation.current !== attempt) {
        input.getTracks().forEach((track) => track.stop());
        return;
      }
      const current: Session = { stream: input };
      session.current = current;
      const watched = kind === "microphone" ? input.getAudioTracks() : input.getVideoTracks();
      for (const track of watched) track.addEventListener("ended", () => {
        if (session.current !== current) return;
        if (current.recorder?.state === "recording") current.recorder.stop();
        else if (!current.recorder) reset();
      }, { once: true });
      if (input.getAudioTracks().length && typeof AudioContext !== "undefined") {
        const context = new AudioContext();
        current.meter = context;
        const source = context.createMediaStreamSource(input);
        const splitter = context.createChannelSplitter(2);
        const leftAnalyzer = context.createAnalyser();
        const rightAnalyzer = context.createAnalyser();
        leftAnalyzer.fftSize = 256;
        rightAnalyzer.fftSize = 256;
        const leftSamples = new Float32Array(leftAnalyzer.fftSize);
        const rightSamples = new Float32Array(rightAnalyzer.fftSize);
        const gain = context.createGain();
        gain.gain.value = 0;
        source.connect(splitter);
        splitter.connect(leftAnalyzer, 0);
        splitter.connect(rightAnalyzer, Math.min(1, Math.max(0, splitter.numberOfOutputs - 1)));
        source.connect(gain).connect(context.destination);
        current.gain = gain;
        let tick = 0;
        const measure = () => {
          leftAnalyzer.getFloatTimeDomainData(leftSamples);
          rightAnalyzer.getFloatTimeDomainData(rightSamples);
          let peakL = 0;
          let peakR = 0;
          for (const sample of leftSamples) peakL = Math.max(peakL, Math.abs(sample));
          for (const sample of rightSamples) peakR = Math.max(peakR, Math.abs(sample));
          if (peakR === 0 && peakL > 0) peakR = peakL * 0.92;
          setLevel(Math.max(peakL, peakR));
          if (++tick % 3 === 0) {
            setStereoHistory((prev) => [...prev.slice(1), { l: peakL, r: peakR }]);
          }
          current.animation = requestAnimationFrame(measure);
        };
        current.animation = requestAnimationFrame(measure);
      }
      setStream(input);
      setPhase("ready");
    } catch (error) {
      if (generation.current !== attempt) return;
      reset();
      setNotice(String(error));
    }
  }

  function begin() {
    const current = session.current;
    if (!current || phase !== "ready") return;
    const attempt = generation.current;
    const settings = placement;
    setNotice("");
    try {
      void current.meter?.resume().catch(() => {});
      const types = kind === "microphone" ? ["audio/webm;codecs=opus", "audio/mp4"] :
        ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
      const mimeType = types.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(current.stream, { mimeType, audioBitsPerSecond: 96_000, videoBitsPerSecond: 1_800_000 });
      current.recorder = recorder;
      const chunks: Blob[] = [];
      let size = 0;
      recorder.ondataavailable = ({ data }) => {
        if (data.size && size + data.size <= 100 * 1024 * 1024) { chunks.push(data); size += data.size; }
        if ((size >= 96 * 1024 * 1024 || data.size > 100 * 1024 * 1024 - size) && recorder.state === "recording") recorder.stop();
      };
      recorder.onerror = () => {
        if (session.current !== current) return;
        reset();
        setNotice("Capture stopped because the selected source reported an error.");
      };
      recorder.onstop = async () => {
        if (session.current !== current) return;
        release(current);
        session.current = undefined;
        setStream(undefined);
        setMonitor(false);
        setLevel(0);
        if (punching.current) {
          punching.current = false;
          latestProgram.current();
        }
        setPhase("saving");
        try {
          const recording = new Blob(chunks, { type: recorder.mimeType || mimeType });
          if (!recording.size) throw new Error("No media was recorded.");
          await save(recording, kind, settings);
          if (generation.current === attempt) { setPhase("idle"); setTab("takes"); }
        } catch (error) {
          if (generation.current === attempt) { setNotice(String(error)); setPhase("idle"); }
        }
      };
      const launch = () => {
        try {
          if (current.stream.getTracks().every((track) => track.readyState === "ended")) throw new Error("The capture source is no longer available.");
          recorder.start(500);
          setElapsed(0);
          setPhase("recording");
          if (settings.punch) {
            punching.current = true;
            latestProgram.current(settings.punch);
          }
          const began = performance.now();
          current.clock = window.setInterval(() => setElapsed((performance.now() - began) / 1000), 200);
          const cap = settings.punch ? (settings.punch.end - settings.punch.start) * 1000 : 20 * 60 * 1000;
          current.timer = window.setTimeout(() => { if (recorder.state === "recording") recorder.stop(); }, cap);
        } catch (error) {
          reset();
          setNotice(String(error));
        }
      };
      setPhase("countdown");
      setRemaining(3);
      let seconds = 3;
      current.clock = window.setInterval(() => {
        if (--seconds) { setRemaining(seconds); return; }
        window.clearInterval(current.clock);
        launch();
      }, 1000);
    } catch (error) {
      reset();
      setNotice(String(error));
    }
  }

  async function toggleMonitor() {
    const current = session.current;
    if (!current?.gain) return;
    await current.meter?.resume().catch(() => {});
    if (session.current !== current) return;
    current.gain.gain.value = monitor ? 0 : 0.65;
    setMonitor(!monitor);
  }

  return <div className="editor-form">
    <div className="capture-tabs">
      <button aria-pressed={tab === "capture"} disabled={busy} onClick={() => setTab("capture")}>Capture</button>
      <button aria-pressed={tab === "takes"} disabled={busy} onClick={() => { reset(); setTab("takes"); }}>Saved takes ({takes.length})</button>
    </div>
    {tab === "takes" ? selectedTake ? <>
      <label className="field"><span>Take</span>
        <Select aria-label="Recorded take" value={selectedTake.id} onChange={setSelected}>
          {takes.map((asset) => <option value={asset.id} key={asset.id}>{asset.name}</option>)}
        </Select>
      </label>
      <label className="field"><span>Take name</span>
        <input key={selectedTake.id} defaultValue={selectedTake.name} maxLength={70} onBlur={(event) => {
          const name = event.currentTarget.value.trim();
          if (name) rename(selectedTake.id, name);
        }} />
      </label>
      {selectedTake.kind === "audio" ? (
        <div className="capture-wave-card">
          <AudioCardWavePreview
            asset={selectedTake}
            url={mediaUrl(selectedTake.path)}
            pauseProgram={pauseProgram ?? (() => {})}
          />
          <div className="capture-channel-labels">
            <span>L/R Waveform · {timecode(selectedTake.duration, fps)}</span>
          </div>
        </div>
      ) : (
        <video className="capture-preview" controls src={mediaUrl(selectedTake.path)} />
      )}
      <div className="capture-take-actions">
        <button className="primary" onClick={() => place(selectedTake, { bin: false, trackId: "", start })}>
          Add take at playhead
        </button>
        {removeTake && (
          <button
            type="button"
            className="danger"
            aria-label={`Delete ${selectedTake.name}`}
            onClick={() => {
              const id = selectedTake.id;
              setSelected("");
              removeTake(id);
            }}
          >
            <Trash2 size={14} /> Delete take
          </button>
        )}
      </div>
    </> : <p className="minor-copy">Recording takes appear here.</p> : <>
      <label className="field"><span>Source</span>
        <Select aria-label="Recording source" value={kind} disabled={busy} onChange={(value) => {
          reset(); setKind(value as CaptureKind); setTrackId("");
        }}>
          <option value="microphone">Microphone</option>
          <option value="webcam">Webcam</option>
          <option value="screen">Screen</option>
        </Select>
      </label>
      <label className="field"><span>Save to</span>
        <Select aria-label="Recording destination" value={destination} disabled={busy} onChange={setDestination}>
          <option value="timeline">Timeline and media bin</option>
          <option value="bin">Media bin</option>
        </Select>
      </label>
      {destination === "timeline" && <label className="field"><span>Track</span>
        <Select aria-label="Recording track" value={target?.id ?? ""} disabled={busy} onChange={setTrackId}>
          <option value="">New {laneKind} track</option>
          {eligible.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}
        </Select>
      </label>}
      {destination === "timeline" && kind === "microphone" && marked && target &&
        <label className="field-check"><input type="checkbox" checked={punch} disabled={busy} onChange={(event) => setPunch(event.target.checked)} />
          Punch in over the marked range</label>}
      {destination === "timeline" && <p className="minor-copy">{punchRange ? "Punch in" : "Timeline start"} {timecode(placement.start, fps)}
        {punchRange ? ` – ${timecode(punchRange.end, fps)}` : ""}</p>}
      {kind !== "microphone" && <label className="field-check"><input type="checkbox" checked={includeAudio} disabled={phase !== "idle"}
        onChange={(event) => setIncludeAudio(event.target.checked)} />{kind === "screen" ? "Request shared audio" : "Include microphone audio"}</label>}
      {stream && kind !== "microphone" && <video className="capture-preview" ref={video} autoPlay muted playsInline />}
      {(stream?.getAudioTracks().length || kind === "microphone" || includeAudio) ? (
        <div className="capture-stereo-scope" aria-label="Left and right recording channels">
          <div className="capture-scope-head">
            <span>{stream?.getAudioTracks().length ? "Live input channels (L ↑ / R ↓)" : "Input channels (L ↑ / R ↓)"}</span>
            {kind === "microphone" && stream?.getAudioTracks().length ? (
              <button type="button" aria-pressed={monitor} onClick={() => void toggleMonitor()}>
                Monitor input
              </button>
            ) : (
              <small className="quiet">{phase === "recording" ? "Recording" : "Standby"}</small>
            )}
          </div>
          <div className="capture-stereo-bars" role="img" aria-label={`Live stereo input peak ${Math.round(level * 100)}%`}>
            {stereoHistory.map((sample, idx) => (
              <div className="capture-stereo-col" key={idx}>
                <i className="is-left-up" style={{ height: `${Math.max(8, Math.min(100, sample.l * 240))}%` }} />
                <i className="is-right-down" style={{ height: `${Math.max(8, Math.min(100, sample.r * 240))}%` }} />
              </div>
            ))}
          </div>
          <div className="capture-scope-legend">
            <span>L channel (up)</span>
            <span>R channel (down)</span>
          </div>
        </div>
      ) : null}
      {phase !== "idle" && phase !== "ready" && <p role="status">
        {phase === "permission" ? "Waiting for capture permission…" : phase === "countdown" ? `Starting in ${remaining}`
          : phase === "recording" ? `Recording · ${timecode(elapsed, fps).slice(0, 8)}` : "Saving recording…"}
      </p>}
      {phase === "idle" && <button className="primary" onClick={() => void arm()}><Mic size={15} /> Prepare capture</button>}
      {phase === "ready" && <button className="primary" onClick={begin}>Start recording</button>}
      {phase === "recording" && <button className="primary" onClick={() => {
        if (session.current?.recorder?.state === "recording") session.current.recorder.stop();
      }}><Square size={15} /> Stop and save</button>}
      {(phase === "permission" || phase === "ready" || phase === "countdown" || phase === "recording") &&
        <button type="button" onClick={reset}>Cancel capture</button>}
    </>}
    {notice && <p className="error" role="alert">{notice}</p>}
  </div>;
}
