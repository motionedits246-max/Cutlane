import { Select } from "./select";
import { useEffect, useState } from "react";
import * as io from "./desktop";
import type { Asset } from "./model";
import type { FrameMemory } from "./frame-effects";
import effects from "./preset-effects.json";

let cacheBudget = 0;
const histories = new Set<{ memory: WeakRef<FrameMemory>; latest: number }>();
const historyEntries = new WeakMap<FrameMemory, { memory: WeakRef<FrameMemory>; latest: number }>();
const effectCosts = new Map<string, { mean: number; samples: number }>();

export function configureCacheBudget(mb: number) {
  cacheBudget = mb * 1024 * 1024;
  trimFrameCache();
}

function trimFrameCache() {
  if (!cacheBudget) return;
  const active: { memory: FrameMemory; latest: number }[] = [];
  let bytes = 0;
  for (const entry of histories) {
    const memory = entry.memory.deref();
    if (!memory) { histories.delete(entry); continue; }
    bytes += (memory.feedback?.data.byteLength ?? 0) + memory.previous.reduce((size, frame) => size + frame.pixels.data.byteLength, 0);
    active.push({ memory, latest: entry.latest });
  }
  if (bytes <= cacheBudget) return;
  for (const { memory } of active.sort((a, b) => a.latest - b.latest)) {
    while (bytes > cacheBudget && memory.previous.length) bytes -= memory.previous.shift()!.pixels.data.byteLength;
    if (bytes > cacheBudget && memory.feedback) {
      bytes -= memory.feedback.data.byteLength;
      memory.feedback = undefined;
    }
    if (bytes <= cacheBudget) break;
  }
}

export function recordFrameHistory(memory: FrameMemory) {
  if (!memory.previous.length && !memory.feedback) return;
  const entry = historyEntries.get(memory) ?? { memory: new WeakRef(memory), latest: performance.now() };
  entry.latest = performance.now();
  historyEntries.set(memory, entry);
  histories.add(entry);
  trimFrameCache();
}

export function recordEffectTime(id: string, elapsed: number) {
  const last = effectCosts.get(id);
  effectCosts.set(id, { mean: last ? last.mean + (elapsed - last.mean) * .12 : elapsed, samples: (last?.samples ?? 0) + 1 });
}

export function cpuUse(before: io.SystemSample, after: io.SystemSample) {
  const total = after.kernel - before.kernel + after.user - before.user;
  return total > 0 ? Math.max(0, Math.min(100, 100 * (total - (after.idle - before.idle)) / total)) : undefined;
}

const size = (bytes: number, unit: "GB" | "MB" = "MB") => `${(bytes / (unit === "GB" ? 2 ** 30 : 2 ** 20)).toFixed(1)} ${unit}`;

export function PerformancePanel({ dropped, fps, budget, changeBudget }: {
  dropped: number; fps: number; budget: number; changeBudget: (value: number) => void;
}) {
  const [system, setSystem] = useState<io.SystemSample>();
  const [cpu, setCpu] = useState<number>();
  const [gpu, setGpu] = useState<number | null>();
  const [costs, setCosts] = useState<[string, { mean: number; samples: number }][]>([]);
  useEffect(() => {
    let stopped = false, pending = false, tick = 0;
    let previous: io.SystemSample | undefined;
    async function load() {
      if (pending || stopped) return;
      setCosts([...effectCosts].sort((a, b) => b[1].mean - a[1].mean).slice(0, 12));
      if (!io.desktop) return;
      pending = true;
      try {
        const sample = await io.systemSample();
        if (stopped) return;
        setSystem(sample);
        if (previous) setCpu(cpuUse(previous, sample));
        previous = sample;
        if (tick++ % 4 === 0) {
          const value = await io.gpuSample().catch(() => null);
          if (!stopped) setGpu(value);
        }
      } catch { /* The host can be unavailable while changing projects. */ }
      finally { pending = false; }
    }
    void load();
    const timer = window.setInterval(() => void load(), 1500);
    return () => { stopped = true; window.clearInterval(timer); };
  }, []);
  return <div className="editor-form">
    <dl className="details">
      <div><dt>CPU</dt><dd>{cpu === undefined ? "Unavailable" : `${cpu.toFixed(0)}%`}</dd></div>
      <div><dt>GPU load</dt><dd>{gpu == null ? "Unavailable" : `${gpu.toFixed(0)}%`}</dd></div>
      <div><dt>RAM</dt><dd>{system ? `${size(system.memoryTotal - system.memoryAvailable, "GB")} / ${size(system.memoryTotal, "GB")}` : "Unavailable"}</dd></div>
      <div><dt>Free cache disk space</dt><dd>{system?.diskAvailable != null ? size(system.diskAvailable, "GB") : "Unavailable"}</dd></div>
      <div><dt>Frames dropped</dt><dd>{dropped}</dd></div>
    </dl>
    <label className="field"><span>Preview memory budget</span>
      <Select aria-label="Preview memory budget" value={budget} onChange={(value) => changeBudget(Number(value))}>
        <option value={0}>Automatic</option><option value={128}>128 MB</option><option value={256}>256 MB</option><option value={512}>512 MB</option>
      </Select>
    </label>
    <h3>Measured frame effects</h3>
    {!costs.length && <p className="quiet">Play or scrub a clip with a frame effect to measure it.</p>}
    <dl className="details">{costs.map(([id, value]) => <div key={id}>
      <dt>{(effects as Record<string, { name: string }>)[id]?.name ?? id}</dt><dd>{value.mean.toFixed(1)} ms/frame</dd>
    </div>)}</dl>
    {costs[0]?.[1].mean > 500 / fps && <p className="minor-copy">A frame effect takes more than half the frame time. Create a low-resolution review render for smooth playback.</p>}
  </div>;
}

export function ProjectCachePanel({ assets, busy, purge }: { assets: Asset[]; busy: boolean; purge: (paths: string[]) => void }) {
  const [report, setReport] = useState<io.CacheStatus>();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let stopped = false;
    void io.projectCache(assets).then((value) => { if (!stopped) setReport(value); })
      .catch((reason) => { if (!stopped) setError(String(reason)); });
    return () => { stopped = true; };
  }, [assets]);
  async function run() {
    if (busy || running) return;
    setRunning(true);
    try {
      const result = await io.projectCache(assets, true);
      setReport(result);
      purge(result.removed);
    } catch (reason) { setError(String(reason)); }
    finally { setRunning(false); }
  }
  return <div className="editor-form">
    {report && <dl className="details">
      <div><dt>Location</dt><dd title={report.folder}>{report.folder}</dd></div>
      <div><dt>Project previews</dt><dd>{report.entries} · {size(report.bytes)}</dd></div>
    </dl>}
    <p className="minor-copy">Clear generated posters and preview copies for this project. Cutlane can regenerate them from the original media.</p>
    <button type="button" disabled={busy || running || !report?.entries} onClick={() => void run()}>Clear project previews</button>
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}
