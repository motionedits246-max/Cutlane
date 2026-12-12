import { paintGpuFrameEffect } from "./frame-gpu";
import { initialMatteRefinement, refineMatte } from "./matte-refinement";
import { selectForegroundRegion } from "./subject-isolation";
import { regionalRestoration } from "./regional-restoration";
import { paintFaceEffect, paintPointMask } from "./assisted-vision-render";
import { effectStyle, paintEffectStyle } from "./effect-styles";
import type { ProgramAudio } from "./timeline-signal";
import records from "./preset-effects.json";
import { maskAlphaAt, type Mask } from "./mask";
import type { Key } from "./model";
import { recordFrameHistory, recordEffectTime } from "./performance-panel";

export type Cube = { size: number; data: number[]; min: number[]; max: number[] };
export type FrameInput = {
  amount?: number; asset?: string; blend?: string; channel?: string; mode?: string;
  matteClip?: string;
  x?: number; y?: number; radius?: number; reverse?: boolean; mask?: Mask; lut?: Cube;
  mesh?: number[][]; brush?: number[][]; track?: Key[]; regions?: number[][][];
  mix?: number; speed?:number; seed?:number; options?:Record<string,number|string|boolean>;
};
type Catalog = Record<string, { frame?: string; frameMap?: string }>;
const library = records as Catalog;
export const frameType = (id: string) => library[id]?.frame;
export const frameMap = (id: string) => library[id]?.frameMap;
const unit = (value: number) => Math.max(0,Math.min(1,value));
const clamp = (value:number,lo:number,hi:number) => Math.max(lo,Math.min(hi,value));
const luma = (r:number,g:number,b:number) => .2126*r+.7152*g+.0722*b;

function qualifier(r: number, g: number, b: number, hueTarget: number, tolerance: number, minSat: number, lightLow: number, lightHigh: number) {
  const upper = Math.max(r, g, b), lower = Math.min(r, g, b);
  const span = upper - lower, light = (upper + lower) / 510;
  if (span < 0.01 || light < lightLow || light > lightHigh) return 0;
  const sat = span / Math.max(1, 255 - Math.abs(upper + lower - 255));
  if (sat < minSat) return 0;
  const sector = upper === r ? (g - b) / span : upper === g ? (b - r) / span + 2 : (r - g) / span + 4;
  const hue = (sector * 60 + 360) % 360;
  const delta = Math.abs((hue - hueTarget + 540) % 360 - 180);
  return unit((tolerance - delta) / Math.max(2, tolerance * .24));
}

export function readCube(file: string): Cube {
  if (file.length > 3_000_000) throw new Error("Choose a cube file under 3 MB.");
  let size = 0;
  const data: number[] = [];
  let min = [0,0,0], max = [1,1,1];
  for (const row of file.split(/\r?\n/)) {
    const line = row.split("#",1)[0].trim();
    if (!line || line.startsWith("TITLE")) continue;
    const [head,...values] = line.split(/\s+/);
    if (head === "LUT_3D_SIZE") size = Number(values[0]);
    else if (head === "DOMAIN_MIN") min = values.map(Number);
    else if (head === "DOMAIN_MAX") max = values.map(Number);
    else {
      const values = line.split(/\s+/).map(Number);
      if (values.length !== 3 || values.some((value)=>!Number.isFinite(value)))
        throw new Error("The file contains an invalid cube definition.");
      data.push(...values);
    }
  }
  if (!Number.isInteger(size) || size < 2 || size > 48 || data.length !== 3 * size ** 3 ||
      min.length !== 3 || max.length !== 3 || min.some((v,i)=>!Number.isFinite(v) || !Number.isFinite(max[i]) || v>=max[i]))
    throw new Error("Choose a valid 3D cube with 2 to 48 samples per axis.");
  return { size,data,min,max };
}

const builtIn = (() => {
  const size = 9;
  const data = [];
  for (let b=0;b<size;b++) for (let g=0;g<size;g++) for (let r=0;r<size;r++) {
    const channels=[r,g,b].map((value)=>value/(size-1));
    const exposure=luma(...channels as [number,number,number]);
    data.push(unit(channels[0]*1.14-.02+.06*exposure),unit(channels[1]*1.04+.03*exposure),
      unit(channels[2]*.93+.09*(1-exposure)));
  }
  return { size,data,min:[0,0,0],max:[1,1,1] };
})();

function cubeSampler(cube: Cube) {
  const last = cube.size - 1;
  const axis = cube.min.map((value, i) => Array.from({ length: 256 }, (_, pixel) => {
    const at = unit((pixel / 255 - value) / (cube.max[i] - value)) * last;
    const low = Math.floor(at);
    return { low, high: Math.min(last, low + 1), fraction: at - low };
  }));
  const result = [0, 0, 0];
  return (r: number, g: number, b: number) => {
    const [red, green, blue] = [axis[0][r], axis[1][g], axis[2][b]];
    result.fill(0);
    for (let dz = 0; dz <= 1; dz++) for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) {
      const index = 3 * ((dx ? red.high : red.low) + cube.size *
        ((dy ? green.high : green.low) + cube.size * (dz ? blue.high : blue.low)));
      const weight = (dx ? red.fraction : 1 - red.fraction) * (dy ? green.fraction : 1 - green.fraction) *
        (dz ? blue.fraction : 1 - blue.fraction) * 255;
      for (let i = 0; i < 3; i++) result[i] += cube.data[index + i] * weight;
    }
    return result;
  };
}

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const surface = (width:number,height:number): Context => {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width,height).getContext("2d",{willReadFrequently:true})!;
  const canvas=document.createElement("canvas"); canvas.width=width; canvas.height=height;
  return canvas.getContext("2d",{willReadFrequently:true})!;
};

type FrameView = { at:number; pixels:ImageData };
export type FrameMemory = { previous:FrameView[]; feedback?:ImageData; at?:number };
export function resetMemory(): FrameMemory { return { previous:[] }; }
export const frameHistoryNeeded = (ids:string[]) => ids.some((id)=>
  effectStyle(id)?.history || ["glowtrail","mosh","chroma","lightness","feedback","slits"].includes(frameType(id) ?? ""));

export function frameClock(ids: string[], time: number, fps: number) {
  const frame = Math.max(0,Math.floor(time*fps+.001));
  if (ids.some((id)=>frameType(id)==="stutter")) {
    const pattern = [0,0,0,1,3,3,4,4,4,4,9,9,12,12,12,14];
    return (Math.floor(frame/16)*16+pattern[frame%16])/fps;
  }
  if (ids.some((id)=>frameType(id)==="drop")) {
    const pattern=[0,1,1,3,3,3,6,7,8,8,10,11,11,11,14,15];
    return (Math.floor(frame/16)*16+pattern[frame%16])/fps;
  }
  return time;
}

export function filterFrameDetail(input: ImageData, output: ImageData, strength: number, restore = false) {
  const { width, height, data } = input;
  const out = output.data;
  const row = width * 4;
  const count = width * height * 4;
  const amount = unit(strength);
  const threshold = (0.045 + 0.14 * amount) * 255;
  const blend = restore
    ? (center: number, average: number) => center + clamp(center - average, -10.2, 10.2) * (1.8 * amount)
    : (center: number, average: number) => center + (average - center) * amount;
  for (let at = 0; at < count; at += 4) {
    const light = luma(data[at], data[at + 1], data[at + 2]);
    const tolerance = threshold * (1 - light / 510);
    let red = 2 * data[at], green = 2 * data[at + 1], blue = 2 * data[at + 2];
    let total = 2;
    const x = at % row;
    for (let direction = 0; direction < 4; direction++) {
      const sample = direction === 0 ? at - (x > 0 ? 4 : 0) :
        direction === 1 ? at + (x + 4 < row ? 4 : 0) :
          direction === 2 ? at - (at >= row ? row : 0) :
            at + (at + row < count ? row : 0);
      const difference = Math.abs(luma(data[sample], data[sample + 1], data[sample + 2]) - light);
      const weight = Math.max(0, 1 - difference / tolerance) * data[sample + 3] / 255;
      red += data[sample] * weight;
      green += data[sample + 1] * weight;
      blue += data[sample + 2] * weight;
      total += weight;
    }
    out[at] = blend(data[at], red / total);
    out[at + 1] = blend(data[at + 1], green / total);
    out[at + 2] = blend(data[at + 2], blue / total);
    out[at + 3] = data[at + 3];
  }
}

function blurred(input: ImageData,radius:number) {
  const {width,height} = input;
  const a=surface(width,height), b=surface(width,height);
  a.putImageData(input,0,0);
  b.filter=`blur(${radius}px)`;
  b.drawImage(a.canvas,0,0);
  return b.getImageData(0,0,width,height).data;
}

const tile = (ctx:Context, data: ImageData, width: number, height: number, amount: number) => {
  const value=" .:-=+*#%@";
  const step = Math.max(4,Math.round(width/(85-40*amount)));
  const h = Math.round(step*1.32);
  ctx.fillStyle="#122028";ctx.fillRect(0,0,width,height);
  ctx.font=`600 ${Math.round(h*.99)}px monospace`;
  ctx.textAlign="left";ctx.textBaseline="top";
  for (let y=0;y<height;y+=h) for (let x=0;x<width;x+=step) {
    const i=(Math.min(height-1,y+(h>>1))*width+Math.min(width-1,x+(step>>1)))*4;
    const [r,g,b,a]=data.data.subarray(i,i+4);
    if (!a) continue;
    const idx=Math.round(luma(r,g,b)/255*(value.length-1));
    ctx.fillStyle=`rgb(${Math.round(125+r*.50)} ${Math.round(160+g*.36)} ${Math.round(148+b*.38)})`;
    ctx.fillText(value[idx],x,y);
  }
};

function alignedPrior(current: ImageData, previous: ImageData) {
  const w=current.width,h=current.height;
  const step=Math.max(7,Math.round(w/30));
  const max=Math.max(2,Math.round(w/125));
  const motion: number[][]=[];
  const shade=(data:ImageData,x:number,y:number)=>data.data[(clamp(y,0,h-1)*w+clamp(x,0,w-1))*4+1];
  for (let y=0;y<h;y+=step) for (let x=0;x<w;x+=step) {
    let best=1e10, dx=0,dy=0;
    for (let ny=-max;ny<=max;ny++) for (let nx=-max;nx<=max;nx++) {
      let loss=.5*(Math.abs(nx)+Math.abs(ny));
      for (let j=1;j<step;j+=3) for (let i=1;i<step;i+=3)
        loss+=Math.abs(shade(current,x+i,y+j)-shade(previous,x+i+nx,y+j+ny));
      if (loss<best) { best=loss;dx=nx;dy=ny; }
    }
    motion.push([dx,dy]);
  }
  return {step,motion,cols:Math.ceil(w/step)};
}

export function paintFrameEffects(ctx: Context, effects: string[], inputs: Record<string,FrameInput> | undefined,
  maps: Map<string,ImageData>, time: number, memory: FrameMemory, fps: number, audio?: ProgramAudio) {
  const {width:w,height:h} = ctx.canvas;
  if (memory.at !== undefined && (time < memory.at-.0001 || time-memory.at>.32)) {
    memory.previous.length=0; memory.feedback=undefined;
  }
  const tracking = frameHistoryNeeded(effects);
  const original = tracking ? ctx.getImageData(0,0,w,h) : undefined;
  const history = (frames: number) => {
    const target = time-frames/fps;
    for (let i=memory.previous.length-1;i>=0;i--) {
      if (memory.previous[i].at<=target+.002) return memory.previous[i].pixels;
    }
    return memory.previous[0]?.pixels;
  };
  const ordered = effects.includes("input-lut") || effects.includes("output-lut")
    ? [...effects.filter((id) => id === "input-lut"), ...effects.filter((id) => id !== "input-lut" && id !== "output-lut"),
      ...effects.filter((id) => id === "output-lut")]
    : effects;
  for (const id of ordered) {
    const kind=frameType(id);
    if (!kind || ["stutter","drop"].includes(kind)) continue;
    const start = performance.now();
    try {
    const settings=inputs?.[id] ?? {};
    const amount=unit(settings.amount ?? .7);
    const detail = kind === "denoise" || kind === "restore";
    if (detail && (!amount || paintGpuFrameEffect(ctx, { kind, amount }))) continue;
    if (kind === "lut" && paintGpuFrameEffect(ctx, { kind: "lut", cube: settings.lut ?? builtIn, amount: settings.amount ?? .65 })) continue;
    if (kind === "lumakey" && paintGpuFrameEffect(ctx, { kind: "luma", threshold: unit(settings.amount ?? .16),
      softness: Math.max(.002, unit(Number(settings.options?.softness ?? .08))), white: settings.mode === "white" })) continue;
    if (kind === "matte-refine") {
      const feather = unit(Number(settings.options?.feather ?? initialMatteRefinement.feather));
      const smoothness = unit(Number(settings.options?.smoothness ?? initialMatteRefinement.smoothness));
      const expansion = clamp(Number(settings.options?.expansion ?? initialMatteRefinement.expansion), -1, 1);
      const detail = unit(Number(settings.options?.detail ?? initialMatteRefinement.detail));
      if ((feather || smoothness || expansion || detail) &&
          (detail || !paintGpuFrameEffect(ctx, { kind: "matte-refine", feather, smoothness, expansion }))) {
        const filtered = ctx.createImageData(w, h);
        refineMatte(ctx.getImageData(0, 0, w, h), filtered, { feather, smoothness, expansion, detail }, maps.get(id));
        ctx.putImageData(filtered, 0, 0);
      }
      continue;
    }
    const sampleCube = kind === "lut" ? cubeSampler(settings.lut ?? builtIn) : undefined;
    const current = ctx.getImageData(0,0,w,h);
    if (kind === "eye-contact" || kind === "face-obscure") {
      const result = ctx.createImageData(w,h);
      paintFaceEffect(current, result, settings, time, kind === "eye-contact");
      ctx.putImageData(result, 0, 0);
      continue;
    }
    if (kind === "point-mask" || kind === "point-repair") {
      const plate = maps.get(id);
      if (kind === "point-repair" && !plate) continue;
      paintPointMask(current, settings, time, plate);
      ctx.putImageData(current, 0, 0);
      continue;
    }
    if (kind === "subject-isolation") {
      if (selectForegroundRegion(current, settings, time)) ctx.putImageData(current, 0, 0);
      continue;
    }
    if (kind === "relight" || kind === "portrait-retouch" || kind === "object-repair") {
      const result = ctx.createImageData(w, h);
      const mode = kind === "relight" ? "relight" : kind === "object-repair" || settings.mode === "blemish" ? "inpaint"
        : settings.mode === "teeth" ? "teeth" : "skin";
      regionalRestoration(current, result, settings, time, mode, kind === "object-repair" ? maps.get(id) : undefined);
      ctx.putImageData(result, 0, 0);
      continue;
    }
    if (detail) {
      const filtered = ctx.createImageData(w, h);
      filterFrameDetail(current, filtered, amount, kind === "restore");
      ctx.putImageData(filtered, 0, 0);
      continue;
    }
    if(kind==="style") {
      paintEffectStyle(ctx,id,current,settings,maps.get(id),time,fps,history,audio);
      continue;
    }
    if (kind==="ascii") { tile(ctx,current,w,h,amount); continue; }
    if (kind==="reticle") {
      const keys=settings.track ?? [];
      const next=keys.findIndex(({at})=>at>time);
      const left=next===0 ? keys[0] : next<0 ? keys.at(-1) : keys[next-1];
      const right=next>=0 ? keys[next] : left;
      const mix=left && right && right.at>left.at ? unit((time-left.at)/(right.at-left.at)) : 0;
      const lerp=(a:number,b:number)=>a+(b-a)*mix;
      const x=w*(left ? .5+lerp(left.x ?? 0,right?.x ?? 0)/100 : settings.x ?? .5);
      const y=h*(left ? .5+lerp(left.y ?? 0,right?.y ?? 0)/100 : settings.y ?? .5);
      const radius=Math.min(w,h)*(.072+.052*amount)*lerp(left?.scale ?? 100,right?.scale ?? 100)/100;
      ctx.save(); ctx.translate(x,y); ctx.strokeStyle="#8ff7ce"; ctx.lineWidth=Math.max(1,h*.005);
      ctx.beginPath();
      for (let side=0;side<4;side++) {
        ctx.rotate(Math.PI/2);
        ctx.moveTo(-radius,-radius*.53);ctx.lineTo(-radius,-radius);ctx.lineTo(-radius*.53,-radius);
        ctx.moveTo(-radius*.30,0);ctx.lineTo(-radius*.11,0);
      }
      ctx.moveTo(radius*.48,0);ctx.arc(0,0,radius*.48,0,2*Math.PI);
      ctx.stroke();
      ctx.font=`600 ${Math.round(Math.max(7,radius*.26))}px monospace`;
      ctx.fillStyle="#e1ffeb";ctx.fillText(keys.length ? "LOCK" : "TARGET",radius*1.22,-radius*.73);
      ctx.restore();
      continue;
    }
    const out=ctx.createImageData(w,h);
    const a=current.data,b=out.data;
    const map=maps.get(id)?.data;
    if (frameMap(id)==="asset" && !map) continue;
    const prior=history(kind==="chroma"?4:6)?.data;
    const soften=["depthblur","edgediff","maskblur"].includes(kind) ? blurred(current,Math.max(1,w*.023*amount)) : undefined;
    const grade = kind === "hslgrade" ? {
      hue: clamp(Number(settings.options?.hue ?? 0), 0, 360),
      width: clamp(Number(settings.options?.width ?? 35), 1, 180),
      minSat: unit(Number(settings.options?.minSat ?? .12)),
      low: unit(Number(settings.options?.lightLow ?? 0)),
      high: unit(Number(settings.options?.lightHigh ?? 1)),
      saturation: clamp(Number(settings.options?.saturation ?? .25), -1, 1),
      exposure: clamp(Number(settings.options?.exposure ?? 0), -2, 2),
    } : undefined;
    const motion=kind==="mosh" && memory.previous.length ? alignedPrior(current,memory.previous.at(-1)!.pixels) : undefined;
    const left = (x:number,y:number)=>4*(clamp(y,0,h-1)*w+clamp(x,0,w-1));
    const luminance=(i:number)=>luma(a[i],a[i+1],a[i+2]);
    const matte = (i:number) => map ? (settings.channel==="alpha" ? map[i+3]/255
      : luma(map[i],map[i+1],map[i+2])*map[i+3]/65025) : luminance(i)/255;
    const mapHeight = (x:number,y:number)=>matte(left(x,y));
    const gain=kind==="lut" ? settings.amount ?? .65 : amount;

    if (kind==="pixelsort") {
      b.set(a);
      for (let y=0;y<h;y++) {
        let x=0;
        while (x<w) {
          const first=x;
          while (x<w && luminance(left(x,y)) > 255*(.36-.28*amount) &&
            luminance(left(x,y)) < 255*(.58+.39*amount) && a[left(x,y)+3]>180) x++;
          if (x-first>1) {
            const run=Array.from({length:x-first},(_,i)=>left(first+i,y))
              .sort((a,b)=>luminance(a)-luminance(b));
            if (settings.reverse) run.reverse();
            run.forEach((at,i)=>b.set(a.subarray(at,at+4),left(first+i,y)));
          }
          if (x===first) x++;
        }
      }
      ctx.putImageData(out,0,0);continue;
    }

    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const i=left(x,y), u=x/w,v=y/h,alpha=a[i+3]/255;
      let r=a[i],g=a[i+1],blue=a[i+2], opacity=a[i+3];
      const gray=luma(r,g,blue);
      const near=()=>Math.min(a[left(x-2,y)+3],a[left(x+2,y)+3],a[left(x,y-2)+3],a[left(x,y+2)+3])/255;
      const difference=()=>Math.min(255,
        Math.hypot(luminance(left(x+1,y))-luminance(left(x-1,y)),luminance(left(x,y+1))-luminance(left(x,y-1))));
      const copy=(source:Uint8ClampedArray,at:number,mix=1)=>{
        r=r*(1-mix)+source[at]*mix;g=g*(1-mix)+source[at+1]*mix;blue=blue*(1-mix)+source[at+2]*mix;
        opacity=opacity*(1-mix)+source[at+3]*mix;
      };
      switch (kind) {
        case "skin": {
          const color=Math.max(r,g,blue)-Math.min(r,g,blue);
          const selected=r>g && g>blue && color>16 && color<178 && gray>35 && gray<244
            ? unit(1-Math.abs((r-g)/Math.max(1,g-blue)-1.14)/1.49)*unit((r-blue)/24) : 0;
          const warmth=(1-selected)*amount;
          r+=34*warmth; g+=8*warmth; blue-=23*warmth;
          break;
        }
        case "lut": {
          const [nr,ng,nb] = sampleCube!(r, g, blue);
          r+=(nr-r)*gain;g+=(ng-g)*gain;blue+=(nb-blue)*gain;
          break;
        }
        case "depthblur":
        case "edgediff":
        case "maskblur": {
          const factor=kind==="edgediff" ? unit((difference()-15)/105)
            : kind==="maskblur" ? settings.mask ? maskAlphaAt([settings.mask],time,u,v,w,h)
              : unit((.43-Math.hypot(u-.5,v-.5))*7) : matte(i);
          copy(soften!,i,settings.reverse?1-factor:factor);
          opacity=a[i+3];
          break;
        }
        case "displace":
        case "depthmap":
        case "depthdisplace":
        case "parallax":
        case "zlayer":
        case "diorama":
        case "wireframe": {
          const height=matte(i);
          const phase=Math.sin(time*(kind==="zlayer"?.89:1.38));
          const z=kind==="zlayer" || kind==="diorama" ? Math.round(height*4)/4 : height;
          const dx=kind==="displace" ? (height-.5)*w*.18 : (u-.5)*(z-.38)*w*.35 + phase*z*w*.035;
          const dy=kind==="displace" ? (height-.5)*h*.13 : (v-.5)*(z-.38)*h*.31 + z*h*.028;
          const sx=clamp(Math.round(x+dx*amount),0,w-1),sy=clamp(Math.round(y+dy*amount),0,h-1);
          copy(a,left(sx,sy));
          if (kind==="depthmap" || kind==="diorama" || kind==="wireframe") {
            const light=clamp(.83+2.4*(mapHeight(x+2,y)-mapHeight(x-2,y))+
              1.9*(mapHeight(x,y+2)-mapHeight(x,y-2)),.34,1.49);
            if (kind==="wireframe") {
              const edge=Math.min(sx%14,sy%14)<1 || difference()>63;
              r=edge?85:18;g=edge?228:31;blue=edge?229:48;
            } else { r*=light;g*=light;blue*=light; }
          }
          break;
        }
        case "liquify": {
          let sx=u,sy=v;
          const radius=clamp(settings.radius ?? .19,.02,.6);
          const strokes=settings.brush?.length ? settings.brush.slice(-16) : [[settings.x ?? .5,settings.y ?? .5,1.0]];
          for (const [cx,cy,power] of strokes) {
            const dx=sx-cx,dy=sy-cy, radial=Math.hypot(dx,dy*h/w);
            const strength=unit(1-radial/radius)**2*amount*power;
            if (settings.mode==="push") { sx-=strength*.10;sy+=strength*.04; }
            else if (settings.mode==="pull") { sx+=dx*strength*.85;sy+=dy*strength*.85; }
            else {
              const c=Math.cos(3.1*strength),s=Math.sin(3.1*strength);
              sx=cx+dx*c-dy*s;sy=cy+dx*s+dy*c;
            }
          }
          copy(a,left(Math.round(sx*w),Math.round(sy*h)));break;
        }
        case "mesh": {
          const grid=settings.mesh?.length===16 ? settings.mesh : [[-.01,.07],[.04,-.01],[-.08,.03],[0,-.07]];
          const cell=grid.length===16?4:2,k=cell-1;
          const xx=Math.min(k-1,Math.floor(u*k)), yy=Math.min(k-1,Math.floor(v*k));
          const xf=u*k-xx,yf=v*k-yy, at=yy*cell+xx;
          const component=(index:number)=>(grid[at][index]*(1-xf)+grid[at+1][index]*xf)*(1-yf)
            +(grid[at+cell][index]*(1-xf)+grid[at+cell+1][index]*xf)*yf;
          copy(a,left(Math.round(x+w*amount*component(0)),Math.round(y+h*amount*component(1))));
          break;
        }
        case "neonsketch": {
          const edge=unit((difference()-17)/92);
          r=13+edge*(80+r*.7)*amount;g=21+edge*(169+g*.66)*amount;blue=32+edge*(138+blue*.5)*amount;
          break;
        }
        case "ultraviolet": {
          const blueRise=unit((blue-Math.min(g,r))/100);
          const glow = unit((blueRise+Math.max(0,(gray-154)/300))*1.36)*amount;
          r=r*(1-.65*amount)+120*glow;g=g*(1-.82*amount)+42*glow;blue=blue*(1-.30*amount)+153*glow;
          break;
        }
        case "chroma":
        case "lightness": {
          if (!prior) break;
          const previous=luma(prior[i],prior[i+1],prior[i+2]);
          if (kind==="chroma") {
            r+=amount*(prior[i]-previous-(r-gray));
            g+=amount*(prior[i+1]-previous-(g-gray));
            blue+=amount*(prior[i+2]-previous-(blue-gray));
          } else {r+=(previous-gray)*amount;g+=(previous-gray)*amount;blue+=(previous-gray)*amount;}
          break;
        }
        case "glowtrail": {
          for (const [delay,weight] of [[2,.50],[5,.30],[8,.20]]) {
            const source=history(delay)?.data;
            if (!source) continue;
            const strength=unit((luma(source[i],source[i+1],source[i+2])-122)/115)*weight*amount;
            r+=(255-r)*source[i]*strength/255;g+=(255-g)*source[i+1]*strength/255;blue+=(255-blue)*source[i+2]*strength/255;
          }
          break;
        }
        case "mosh": {
          if (!motion) break;
          const [dx,dy]=motion.motion[Math.floor(y/motion.step)*motion.cols+Math.floor(x/motion.step)];
          const shift=Math.min(1,Math.hypot(dx,dy)*.52);
          const previous=memory.feedback?.data ?? prior;
          if (previous) copy(previous,left(x+dx*2,y+dy*2),unit((.45+shift*.45)*amount));
          break;
        }
        case "feedback": {
          const previous=memory.feedback?.data;
          if (previous) copy(previous,left(Math.round(w*.5+(x-w*.5)*.958-2),Math.round(h*.5+(y-h*.5)*.958+1)),amount*.88);
          break;
        }
        case "slits": {
          const source=history(Math.floor((1-v)*22*amount))?.data;
          if (source) copy(source,i);
          break;
        }
        case "despill": {
          const edge=1-near();
          const leak=unit(edge+.18)*amount;
          if (settings.mode==="blue") blue-=Math.max(0,blue-Math.max(r,g))*leak;
          else g-=Math.max(0,g-Math.max(r,blue))*leak;
          break;
        }
        case "extend": {
          if (alpha>.95) break;
          let best=i;
          const reach=Math.max(1,Math.round(w*.032*amount));
          for (let step=1;step<=reach && a[best+3]===0;step++)
            for (let d=0;d<8;d++) {
              const angle=d*Math.PI/4,at=left(x+Math.round(step*Math.cos(angle)),y+Math.round(step*Math.sin(angle)));
              if (a[at+3]>a[best+3]) best=at;
            }
          if (best!==i) {
            copy(a,best,amount);
            opacity=Math.max(a[i+3],a[best+3]*amount*.64);
          }
          break;
        }
        case "recipegrain": {
          const seed = Math.imul(i + Math.floor(time * fps) * 4099, 16807) >>> 0;
          const noise = (seed % 1021 / 1020 - .5) * amount * 36;
          r += noise; g += noise; blue += noise;
          break;
        }
        case "premul": r*=alpha; g*=alpha; blue*=alpha;break;
        case "unpremul": if (alpha>0) {r/=alpha;g/=alpha;blue/=alpha;}break;
        case "setmatte": opacity=255*alpha*(settings.reverse?1-matte(i):matte(i));break;
        case "trackmatte": {
          if (!settings.matteClip) break;
          const value = map ? (settings.channel === "alpha" ? map[i + 3] / 255
            : luma(map[i], map[i + 1], map[i + 2]) * map[i + 3] / 65025) : 0;
          opacity = 255 * alpha * (settings.reverse ? 1 - value : value);
          break;
        }
        case "hslgrade": {
          if (!grade) break;
          const weight = amount * qualifier(r, g, blue, grade.hue, grade.width, grade.minSat, grade.low, grade.high) *
            (settings.mask ? maskAlphaAt([settings.mask], time, u, v, w, h) : 1);
          const boost = 1 + weight * grade.saturation;
          const brightness = 2 ** (grade.exposure * weight);
          r = (gray + (r - gray) * boost) * brightness;
          g = (gray + (g - gray) * boost) * brightness;
          blue = (gray + (blue - gray) * boost) * brightness;
          break;
        }
        case "lumakey":
        case "differencekey": {
          const softness = Math.max(.002, unit(Number(settings.options?.softness ?? .08)));
          const score = kind === "lumakey" ? (settings.mode === "white" ? 1 - gray / 255 : gray / 255)
            : map ? Math.hypot(r - map[i], g - map[i + 1], blue - map[i + 2]) / 441.673 : 1;
          const threshold = unit(settings.amount ?? .16);
          const edge = unit((score - threshold) / softness);
          opacity = 255 * alpha * edge * edge * (3 - 2 * edge);
          break;
        }
        case "merge": {
          if (!map) break;
          const mix=map[i+3]/255*amount;
          const merge=(value:number,newer:number)=> {
            switch (settings.blend) {
              case "screen": return value+(255-value)*newer/255;
              case "multiply": return value*newer/255;
              case "add": return Math.min(255,value+newer);
              case "difference": return Math.abs(value-newer);
              default: return newer;
            }
          };
          const nextAlpha=alpha+mix*(1-alpha);
          if (nextAlpha>0) {
            r=(r*alpha*(1-mix)+merge(r,map[i])*mix)/nextAlpha;
            g=(g*alpha*(1-mix)+merge(g,map[i+1])*mix)/nextAlpha;
            blue=(blue*alpha*(1-mix)+merge(blue,map[i+2])*mix)/nextAlpha;
          }
          opacity=nextAlpha*255;
          break;
        }
        case "lightwrap": {
          if (!map) break;
          const edge=unit(2*(alpha-near()))*amount;
          r+=(map[i]-r)*edge;g+=(map[i+1]-g)*edge;blue+=(map[i+2]-blue)*edge;
          break;
        }
      }
      b[i]=r; b[i+1]=g; b[i+2]=blue; b[i+3]=opacity;
    }
    ctx.putImageData(out,0,0);
    if (kind==="feedback" || kind==="mosh") memory.feedback=out;
    } finally {
      recordEffectTime(id, performance.now() - start);
    }
  }
  if (original && memory.at !== time) {
    memory.previous.push({ at:time,pixels:original });
    if (memory.previous.length > 24) memory.previous.splice(0, memory.previous.length - 24);
  }
  memory.at=time;
  recordFrameHistory(memory);
}
