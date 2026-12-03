import { useState } from "react";
import { parseTimecode, projectPresets } from "./editor-tools";
import { emptyProject, timecode, type Project } from "./model";
import { Select } from "./select";

export function ProjectStart({ dirty, busy, create }: { dirty: boolean; busy: boolean; create: (project: Project) => void }) {
  const [name, setName] = useState("");
  const [index, setIndex] = useState(0);
  const [fps, setFps] = useState(projectPresets[0].fps);
  const preset = projectPresets[index];
  return <form className="editor-form" onSubmit={(event) => {
    event.preventDefault();
    if (busy) return;
    const project = emptyProject();
    create({ ...project, name: name.trim() || project.name, width: preset.width,
      height: preset.height, fps, matchFirstClip: preset.matchFirstClip });
  }}>
    <label className="field"><span>Project name</span>
      <input autoFocus placeholder="Untitled project" maxLength={70} value={name}
        onChange={(event) => setName(event.currentTarget.value)} />
    </label>
    <label className="field"><span>Canvas preset</span>
      <Select aria-label="Canvas preset" value={String(index)} onChange={(value) => {
        const next = +value;
        setIndex(next);
        setFps(projectPresets[next].fps);
      }}>
        {projectPresets.map((item, i) => <option key={item.name} value={String(i)}>{item.name}</option>)}
      </Select>
    </label>
    <label className="field"><span>{preset.matchFirstClip ? "Fallback frame rate" : "Frame rate"}</span>
      <Select aria-label="New project frame rate" value={String(fps)} onChange={(value) => setFps(+value)}>
        {[24, 25, 30, 48, 50, 60].map((rate) => <option key={rate} value={rate}>{rate} fps</option>)}
      </Select>
    </label>
    {preset.matchFirstClip ? <small className="minor-copy">The first visual clip sets the canvas dimensions and frame rate when available.</small>
      : <small className="minor-copy">{preset.width} × {preset.height}</small>}
    {dirty && <p className="minor-copy">Your current edit will be kept as a recovery draft.</p>}
    <button className="primary wide" type="submit" disabled={busy}>Create project</button>
  </form>;
}

export function PlayheadTimecode({ fps, duration, time, jump }: {
  fps: number; duration: number; time: number; jump: (at: number) => void;
}) {
  const [value, setValue] = useState(() => timecode(time, fps));
  const [error, setError] = useState("");
  return <form className="editor-form" onSubmit={(event) => {
    event.preventDefault();
    const at = parseTimecode(value, fps);
    if (at === undefined || at > duration + 0.5 / fps) {
      setError(`Enter a time from 00:00:00:00 to ${timecode(duration, fps)}.`);
      return;
    }
    jump(at);
  }}>
    <label className="field"><span>Timecode or seconds</span>
      <input aria-label="Timeline timecode" autoFocus value={value} onFocus={(event) => event.currentTarget.select()}
        aria-invalid={!!error} onChange={(event) => { setValue(event.currentTarget.value); setError(""); }} />
    </label>
    {error && <small role="alert">{error}</small>}
    <button className="primary wide" type="submit">Jump to time</button>
  </form>;
}
