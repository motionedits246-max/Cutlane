import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { timecode, type Track } from "./model";
import { Select } from "./select";

export function VoiceOver({ tracks, start, save }: {
  tracks: Track[];
  start: number;
  save: (audio: Blob, trackId: string) => Promise<void>;
}) {
  const [trackId, setTrackId] = useState("");
  const [phase, setPhase] = useState("idle");
  const [remaining, setRemaining] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [notice, setNotice] = useState("");
  const stream = useRef<MediaStream>(undefined);
  const recorder = useRef<MediaRecorder>(undefined);
  const clock = useRef<number>(undefined);
  const disposed = useRef(false);
  const target = tracks.find((track) => track.id === trackId);
  const closeMic = () => { stream.current?.getTracks().forEach((track) => track.stop()); stream.current = undefined; };
  const clearClock = () => window.clearInterval(clock.current);
  useEffect(() => {
    disposed.current = false;
    return () => {
      disposed.current = true;
      clearClock();
      if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
      closeMic();
    };
  }, []);

  async function begin() {
    setNotice("");
    setPhase("permission");
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")
        throw new Error("Microphone recording is unavailable in this environment.");
      const microphone = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (disposed.current) { microphone.getTracks().forEach((track) => track.stop()); return; }
      stream.current = microphone;
      const input = new MediaRecorder(microphone, { audioBitsPerSecond: 96_000 });
      recorder.current = input;
      const chunks: Blob[] = [];
      let failed = false;
      input.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      input.onerror = () => {
        failed = true;
        clearClock();
        closeMic();
        if (!disposed.current) {
          setPhase("idle");
          setNotice("Recording stopped because the microphone reported an error.");
        }
      };
      input.onstop = async () => {
        clearClock();
        closeMic();
        if (disposed.current || failed) return;
        setPhase("saving");
        try {
          const audio = new Blob(chunks, { type: input.mimeType });
          if (!audio.size) throw new Error("No audio was recorded.");
          await save(audio, target?.id ?? "");
        } catch (error) {
          if (disposed.current) return;
          setNotice(error instanceof Error ? error.message : String(error));
          setPhase("idle");
        }
      };
      setRemaining(3);
      setPhase("countdown");
      let countdown = 3;
      clock.current = window.setInterval(() => {
        countdown--;
        setRemaining(countdown);
        if (countdown > 0) return;
        clearClock();
        try {
          input.start(1000);
        } catch (error) {
          closeMic();
          setNotice(error instanceof Error ? error.message : String(error));
          setPhase("idle");
          return;
        }
        const started = performance.now();
        setElapsed(0);
        setPhase("recording");
        clock.current = window.setInterval(() => setElapsed((performance.now() - started) / 1000), 250);
      }, 1000);
    } catch (error) {
      closeMic();
      if (disposed.current) return;
      setNotice(error instanceof Error ? error.message : String(error));
      setPhase("idle");
    }
  }

  return <div className="editor-form">
    {phase === "idle" && <label className="field"><span>Audio track</span>
      <Select aria-label="Voice-over track" value={target?.id ?? ""} onChange={setTrackId}>
        <option value="">New audio track</option>
        {tracks.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}
      </Select>
    </label>}
    <p className="minor-copy">Timeline start {timecode(start, 30).slice(0, 8)}</p>
    {phase !== "idle" && <p role="status">
      {phase === "permission" ? "Waiting for microphone access…" : phase === "countdown" ? `Starting in ${remaining}`
        : phase === "recording" ? `Recording · ${timecode(elapsed, 30).slice(0, 8)}` : "Saving take…"}
    </p>}
    {notice && <p className="error" role="alert">{notice}</p>}
    {phase === "idle" && <button className="primary" onClick={() => void begin()}><Mic size={16} /> Start recording</button>}
    {phase === "recording" && <button className="primary" onClick={() => {
      if (recorder.current?.state === "recording") { setPhase("saving"); recorder.current.stop(); }
    }}><Square size={15} /> Stop and add take</button>}
  </div>;
}
