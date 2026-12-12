import { effectStyle } from "./effect-styles";
import { EffectStyleControls } from "./effect-style-controls";
import { useState, type PointerEvent } from "react";
import { frameMap, frameType, readCube, type FrameInput } from "./frame-effects";
import { createMask } from "./mask";
import { restorationRadius } from "./regional-restoration";
import { Select } from "./select";
import type { Asset, Clip } from "./model";

export function FrameControls({id,clip,assets,clips,change,trackPoint}: {
  id: string; clip: Clip; assets: Asset[]; change: (value: FrameInput) => void; trackPoint: (id: string)=>void;
  clips?: Clip[];
}) {
  const kind = frameType(id);
  const input = clip.frameInputs?.[id] ?? {};
  const [error,setError] = useState("");
  const [brushCursor, setBrushCursor] = useState({ x: 50, y: 50 });
  if (!kind || ["matte-refine", "subject-isolation", "point-mask"].includes(kind)) return null;
  if (effectStyle(id)) return <EffectStyleControls id={id} clip={clip} assets={assets} change={change} trackPoint={trackPoint} />;
  const update = (patch: Partial<FrameInput>)=>change({...input,...patch});
  const unit=(value:number)=>Math.max(0,Math.min(1,value));
  const geometry=(event:PointerEvent<HTMLElement>)=>{
    const bounds=event.currentTarget.getBoundingClientRect();
    return [unit((event.clientX-bounds.left)/bounds.width),unit((event.clientY-bounds.top)/bounds.height)];
  };
  const map=frameMap(id);
  const region = kind === "relight" || kind === "portrait-retouch" || kind === "object-repair";
  const repairMode = input.mode === "blemish" || kind === "object-repair" ? "inpaint" :
    kind === "relight" ? "relight" : input.mode === "teeth" ? "teeth" : "skin";
  const defaultStrength = kind === "portrait-retouch" ? .26 : region ? .65 : .7;

  const key = kind === "lumakey" || kind === "differencekey";
  const touch = (event: PointerEvent<HTMLDivElement>, reset: boolean) => {
    if (event.target !== event.currentTarget) return;
    if (reset) event.currentTarget.setPointerCapture(event.pointerId);
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    update({brush: [...(reset ? [] : input.brush ?? []),[...geometry(event),1]].slice(-16)});
  };
  return <div className="frame-controls">
    {!["stutter","drop","premul","unpremul","trackmatte"].includes(kind) && <label className="field">
      <span>{key ? "Threshold" : kind === "lut" ? "Blend" : "Strength"}</span>
      <input type="range" min={0} max={100} value={Math.round((input.amount ?? (key ? .16 : defaultStrength))*100)}
        onChange={(event)=>update({amount:Number(event.currentTarget.value)/100})} />
    </label>}
    {kind === "portrait-retouch" && <label className="field"><span>Retouch mode</span>
      <Select aria-label="Retouch mode" value={input.mode ?? "skin"} onChange={(mode) => update({ mode, radius: undefined })}>
        <option value="skin">Skin smoothing</option>
        <option value="blemish">Blemish removal</option>
        <option value="teeth">Teeth brightening</option>
      </Select>
    </label>}
    {kind === "object-repair" && <label className="field"><span>Clean plate</span>
      <Select value={input.asset ?? ""} onChange={(asset) => update({ asset: asset || undefined,
        radius: !asset && (input.radius ?? 0) > .45 ? .45 : input.radius })}>
        <option value="">Fill from surrounding pixels</option>
        {assets.filter((item) => item.kind === "image" && item.id !== clip.assetId)
          .map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </Select>
    </label>}
    {region && <>
      {([["x", "Horizontal position"], ["y", "Vertical position"]] as const).map(([axis, label]) => <label key={axis} className="field">
        <span>{label}</span>
        <input type="range" aria-label={label} min={0} max={100} value={(input[axis] ?? .5) * 100}
          onChange={(event) => update({ [axis]: event.currentTarget.valueAsNumber / 100, track: undefined })} />
      </label>)}
      <label className="field"><span>Region radius</span>
        <input type="range" aria-label="Region radius" min={1} max={kind === "object-repair" && input.asset ? 75 : 45} step={.5}
          value={(input.radius ?? restorationRadius(repairMode)) * 100}
          onChange={(event) => update({ radius: event.currentTarget.valueAsNumber / 100 })} />
      </label>
      <label className="field"><span>Edge feather</span>
        <input type="range" aria-label="Region edge feather" min={5} max={90} value={Number(input.options?.feather ?? .36) * 100}
          onChange={(event) => update({ options: { ...input.options, feather: event.currentTarget.valueAsNumber / 100 } })} />
      </label>
      {kind === "relight" && <label className="field"><span>Light warmth</span>
        <input type="range" aria-label="Light warmth" min={-100} max={100} value={Number(input.options?.warmth ?? .08) * 100}
          onChange={(event) => update({ options: { ...input.options, warmth: event.currentTarget.valueAsNumber / 100 } })} />
      </label>}
      {assets.some((asset) => asset.id === clip.assetId && asset.kind === "video") &&
        <button type="button" onClick={() => trackPoint(id)}>Track restoration region from first frame</button>}
    </>}
    {map && <label className="field">
      <span>{kind === "differencekey" ? "Clean plate" : map === "depth" ? "Depth map" : "Source"}</span>
      <Select value={input.asset ?? ""} onChange={(asset)=>update({asset:asset || undefined})}>
        <option value="">{map === "depth" ? "Estimated from brightness" : "Choose imported media"}</option>
        {assets.filter(({kind})=>kind !== "audio").map(({id,name})=><option key={id} value={id}>{name}</option>)}
      </Select>
    </label>}
    {key && <label className="field"><span>Edge softness</span><input aria-label="Key edge softness" type="range" min={0} max={100}
      value={Math.round(Number(input.options?.softness ?? .08) * 100)}
      onChange={(event) => update({ options: { ...input.options, softness: event.currentTarget.valueAsNumber / 100 } })} /></label>}
    {kind === "lumakey" && <label className="field"><span>Remove</span>
      <Select aria-label="Luma key background" value={input.mode ?? "black"} onChange={(mode) => update({ mode })}>
        <option value="black">Dark background</option><option value="white">Light background</option>
      </Select></label>}
    {kind === "trackmatte" && <label className="field"><span>Matte clip</span>
      <Select aria-label="Track matte source" value={input.matteClip ?? ""} onChange={(matteClip) => update({ matteClip })}>
        <option value="">Choose another picture clip</option>
        {clips?.filter((item) => item.id !== clip.id && item.trackId !== clip.trackId &&
          assets.some((asset) => asset.id === item.assetId && asset.kind !== "audio"))
          .map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </Select></label>}
    {kind === "lut" && <label className="field">
      <span>3D LUT</span>
      <input type="file" accept=".cube" onChange={async (event)=> {
        const file=event.currentTarget.files?.[0];
        if (!file) return;
        try { update({lut:readCube(await file.text())}); setError(""); }
        catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
      }} />
      {error && <small role="alert">{error}</small>}
    </label>}
    {kind === "maskblur" && <label className="field">
      <span>Blur mask</span>
      <Select value={input.mask?.id ?? ""} onChange={(mask)=>update({mask:clip.masks?.find(({id})=>id===mask)})}>
        <option value="">Center circle</option>
        {clip.masks?.map(({id,shape})=><option key={id} value={id}>{shape}</option>)}
      </Select>
    </label>}
    {kind === "maskblur" && assets.find(({ id }) => id === clip.assetId)?.kind === "video" &&
      <button className="wide" type="button" onClick={() => trackPoint(id)}>Track blur mask from first frame</button>}
    {kind === "hslgrade" && <>
      {([
        ["hue", "Hue center", 0, 360, 1, 0], ["width", "Hue tolerance", 1, 180, 1, 35],
        ["minSat", "Minimum saturation", 0, 1, .01, .12], ["lightLow", "Minimum lightness", 0, 1, .01, 0],
        ["lightHigh", "Maximum lightness", 0, 1, .01, 1], ["saturation", "Saturation change", -1, 1, .01, .25],
        ["exposure", "Exposure change", -2, 2, .01, 0],
      ] as const).map(([field, label, min, max, step, fallback]) => <label className="field" key={field}>
        <span>{label}</span><input type="range" aria-label={label} min={min} max={max} step={step}
          value={Number(input.options?.[field] ?? fallback)} onChange={(event) =>
            update({ options: { ...input.options, [field]: event.currentTarget.valueAsNumber } })} />
      </label>)}
      <label className="field"><span>Grade region</span><Select aria-label="Grade region" value={input.mask?.shape ?? "full"} onChange={(shape) =>
        update({ mask: shape === "full" ? undefined : { ...createMask(shape === "square" ? "square" : "circle"), feather: 15 } })}>
        <option value="full">Full picture</option><option value="circle">Circle window</option><option value="square">Rectangle window</option>
      </Select></label>
      {input.mask && <>{(["x", "y", "width", "height"] as const).map((axis) => <label className="field" key={axis}>
        <span>Window {axis}</span><input type="range" min={axis === "width" || axis === "height" ? 1 : 0} max={100}
          value={input.mask![axis]} onChange={(event) => update({ mask: { ...input.mask!, keys: [], [axis]: event.currentTarget.valueAsNumber } })} />
      </label>)}
      {assets.find(({ id }) => id === clip.assetId)?.kind === "video" &&
        <button type="button" onClick={() => trackPoint(id)}>Track grade window from first frame</button>}</>}
    </>}
    {["maskblur","setmatte","trackmatte","pixelsort"].includes(kind) && <label className="field">
      <span>{kind === "pixelsort" ? "Light to dark" : "Invert matte"}</span>
      <input type="checkbox" checked={input.reverse ?? false} onChange={(event)=>update({reverse:event.currentTarget.checked})} />
    </label>}
    {(kind === "setmatte" || kind === "trackmatte") && <label className="field">
      <span>Matte channel</span>
      <Select value={input.channel ?? "luma"} onChange={(channel)=>update({channel})}>
        <option value="luma">Luminance</option><option value="alpha">Alpha</option>
      </Select>
    </label>}
    {kind === "merge" && <label className="field">
      <span>Blend mode</span>
      <Select value={input.blend ?? "over"} onChange={(blend)=>update({blend})}>
        {["Over","Screen","Multiply","Add","Difference"].map((mode)=><option key={mode} value={mode.toLowerCase()}>{mode}</option>)}
      </Select>
    </label>}
    {kind === "despill" && <label className="field">
      <span>Screen color</span>
      <Select value={input.mode ?? "green"} onChange={(mode)=>update({mode})}>
        <option value="green">Green</option><option value="blue">Blue</option>
      </Select>
    </label>}
    {kind === "reticle" && <>
      {(["x","y"] as const).map((axis)=><label key={axis} className="field">
        <span>{axis.toUpperCase()} position</span>
        <input type="range" min={0} max={100} value={Math.round((input[axis] ?? .5)*100)}
          onChange={(event)=>update({[axis]:Number(event.currentTarget.value)/100,track:undefined})} />
      </label>)}
      {assets.find(({id})=>id===clip.assetId)?.kind === "video" &&
        <button className="wide" type="button" onClick={()=>trackPoint(id)}>Track reticle from first frame</button>}
    </>}
    {kind === "liquify" && <>
      <label className="field"><span>Brush</span>
        <Select value={input.mode ?? "swirl"} onChange={(mode)=>update({mode})}>
          <option value="swirl">Swirl</option><option value="push">Push</option><option value="pull">Pull</option>
        </Select>
      </label>
      <label className="field"><span>Radius</span>
        <input type="range" min="5" max="50" value={(input.radius ?? .19)*100}
          onChange={(event)=>update({radius:Number(event.currentTarget.value)/100})} />
      </label>
      <div className="frame-warp-grid" aria-label="Liquify brush area" onPointerDown={(event)=>touch(event,true)}
        onPointerMove={(event)=>touch(event,false)}>
        {input.brush?.map(([x,y],i)=><i key={i} style={{left:`${x*100}%`,top:`${y*100}%`}} />)}
        <i className="brush-cursor" aria-hidden="true" style={{ left: `${brushCursor.x}%`, top: `${brushCursor.y}%` }} />
      </div>
      <fieldset className="brush-coordinate-controls">
        <legend>Place a liquify brush point</legend>
        {(["x", "y"] as const).map((axis) => <label key={axis} className="field">
          <span>{axis.toUpperCase()} position (%)</span>
          <input type="range" min={0} max={100} value={brushCursor[axis]}
            onChange={(event) => setBrushCursor({ ...brushCursor, [axis]: event.currentTarget.valueAsNumber })} />
          <output>{brushCursor[axis]}%</output>
        </label>)}
        <button type="button" onClick={() => update({ brush: [...(input.brush ?? []), [brushCursor.x / 100, brushCursor.y / 100, 1]].slice(-16) })}>
          Add brush point
        </button>
        <button type="button" disabled={!input.brush?.length} onClick={() => update({ brush: input.brush?.slice(0, -1) })}>
          Remove last brush point
        </button>
      </fieldset>
    </>}
    {kind === "mesh" && <div className="frame-warp-grid" aria-label="Warp mesh">
      {Array.from({length:16},(_,index)=>{
        const x=(index%4+.5)/4,y=(Math.floor(index/4)+.5)/4;
        const [dx,dy]=input.mesh?.[index] ?? [0,0];
        const setPoint = (targetX: number, targetY: number) => {
          const next = Array.from({length:16},(_,i)=>input.mesh?.[i] ?? [0,0]);
          next[index] = [x - unit(targetX), y - unit(targetY)];
          update({ mesh: next });
        };
        return <button type="button" key={index} aria-label={`Warp point ${index+1}, X ${Math.round((x-dx)*100)} percent, Y ${Math.round((y-dy)*100)} percent`}
          title="Arrow keys move the point. Shift moves farther. Home resets the point."
          onKeyDown={(event) => {
            const movement: Record<string, [number, number]> = {
              ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
            };
            const delta = movement[event.key];
            if (!delta && event.key !== "Home") return;
            event.preventDefault();
            event.stopPropagation();
            const step = event.shiftKey ? 0.1 : 0.01;
            if (delta) setPoint(x - dx + delta[0] * step, y - dy + delta[1] * step);
            else setPoint(x, y);
          }}
          style={{left:`${unit(x-dx)*100}%`,top:`${unit(y-dy)*100}%`}}
          onPointerDown={(event)=>event.currentTarget.setPointerCapture(event.pointerId)}
          onPointerMove={(event)=> {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
            const box=event.currentTarget.parentElement!.getBoundingClientRect();
            setPoint((event.clientX-box.left)/box.width, (event.clientY-box.top)/box.height);
          }} />;
      })}
    </div>}
  </div>;
}
