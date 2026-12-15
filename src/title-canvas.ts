import { titleStrength } from "./title-motion";
import { paintFittedTitle } from "./fitted-title";
import { paintAnimatedBackground } from "./animated-background";
import { opacityAt, poseAt, type Clip } from "./model";
import { easeTitle, orderIndex, titleAnimation, typingUnits, type Profile } from "./title-motion";
import { drawTitleTrace } from "./title-traces";
import { titleFont } from "./preset-text";
import { paintOriginalTitle } from "./original-title";
import { paintVector } from "./vector-shapes";
import { complexTitle, paintRichTitle } from "./rich-title";

export type CanvasContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type TitleTiming = { previous?: string; beats?: number[] };
type Glyph = { text: string; x: number; y: number; width: number; row: number };
type Pose = {
  x?: number; y?: number; sx?: number; sy?: number; turn?: number; skew?: number; alpha?: number;
  color?: string; text?: string; blur?: number; glow?: string; stroke?: number; outlineOnly?: boolean;
};
type OptionValue = string | number;

const PI = Math.PI;
const tau = 2 * PI;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const fract = (x: number) => x - Math.floor(x);
const noise = (n: number, seed: number) => fract(Math.sin((n + 17) * 12.9898 + seed * 78.233) * 43758.5453);
const pulse = (p: number) => Math.sin(PI * clamp(p));
const bounce = (p: number) => p >= 1 ? 1 : 1 - Math.abs(Math.cos(PI * 1.5 * p)) * (1 - p) ** 2.2;
const back = (p: number, amount = 1.7) => 1 + (p - 1) ** 2 * ((amount + 1) * (p - 1) + amount);
const wordTokens = (text: string) => text.match(/\S+|\s+/gu) ?? [];

function layout(ctx: CanvasContext, text: string, unit: Profile["unit"], size: number, maxWidth: number): Glyph[] {
  const rows: string[][] = [];
  for (const line of text.split("\n")) {
    let row: string[] = [];
    let measured = 0;
    for (const group of wordTokens(line)) {
      const width = ctx.measureText(group).width;
      if (row.length && measured + width > maxWidth && group.trim()) {
        rows.push(row);
        row = [];
        measured = 0;
      }
      row.push(group);
      measured += width;
    }
    rows.push(row);
  }
  const result: Glyph[] = [];
  for (const [row, parts] of rows.entries()) {
    const line = parts.join("");
    const direction = /\p{Script=Arabic}|\p{Script=Hebrew}|\p{Script=Syriac}/u.test(line) ? "rtl" : "ltr";
    const y = (row - (rows.length - 1) / 2) * size * 1.22;
    if (unit === "line" || unit === "block") {
      if (line.trim()) result.push({ text: line, x: 0, y, width: ctx.measureText(line).width, row });
      continue;
    }
    const units = unit === "word" ? parts : parts.flatMap((part) => {
      // The common Latin ligatures remain shaped as one unit along with joined scripts.
      if (/^(?:fi|fl|ffi|ffl)$/i.test(part)) return [part];
      const groups = part.split(/(ffi|ffl|fi|fl)/u);
      return groups.flatMap((group) => /^(ffi|ffl|fi|fl)$/.test(group) ? [group] : typingUnits(group, "characters"));
    });
    const width = ctx.measureText(line).width;
    let prefix = "";
    for (const item of units) {
      const start = ctx.measureText(prefix).width;
      prefix += item;
      const advance = ctx.measureText(prefix).width - start;
      if (!item.trim()) continue;
      const x = (start + advance / 2 - width / 2) * (direction === "rtl" ? -1 : 1);
      result.push({ text: item, x, y, width: Math.max(1, advance), row });
    }
  }
  return result;
}

function timingForWords(clip: Clip, words: Glyph[]) {
  const cues = (clip.wordTiming ?? []).filter((cue) => Number.isFinite(cue.start) && cue.end > cue.start);
  const key = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, "");
  if (cues.length === words.length && words.every((word, i) => key(word.text) === key(cues[i].text))) {
    const trim = clip.source / Math.max(.01,clip.rate);
    return cues.map(({ start, end }) => [start-trim, end-trim]);
  }
  // Imported captions and plain titles do not provide word cues. Keep their caption length.
  return words.map((_, i) => [i * clip.length / words.length, (i + 1) * clip.length / words.length]);
}

function box(ctx: CanvasContext, x: number, y: number, w: number, h: number, radius: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.max(0, radius));
  ctx.fill();
}

function intersect(ctx: CanvasContext, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.rect(x, y, Math.max(0, w), Math.max(0, h));
  ctx.clip();
}

export function paintAdvancedTitle(ctx: CanvasContext, clip: Clip, time: number, timing: TitleTiming = {}) {
  const settings = clip.textVisual?.animation;
  if (!settings && clip.textVisual?.autoFit) {
    if (clip.textVisual.rich) paintRichTitle(ctx, clip, time);
    else paintFittedTitle(ctx, clip, time);
    return;
  }
  if (clip.textVisual?.rich || (!settings && complexTitle(clip.text ?? clip.label))) {
    paintRichTitle(ctx, clip, time);
    return;
  }
  const profile = titleAnimation(settings?.id);
  if (!settings || profile?.renderer !== "canvas") {
    if (clip.textVisual?.font?.startsWith("system:")) paintRichTitle(ctx, clip, time);
    return;
  }
  const text = (clip.text ?? clip.label).slice(0,1000);
  if (!text.trim()) return;
  const originalPreset = settings.id.startsWith("x");
  const id = Number(settings.id.slice(originalPreset ? 1 : 2));
  const width = ctx.canvas.width, height = ctx.canvas.height;
  const px = height / 1080;
  const pose = poseAt(clip, time);
  const strength = titleStrength(settings, time, clip.length);
  const speed = settings.speed ?? 1;
  const delay = settings.delay ?? 0;
  const seed = settings.seed ?? 5;
  const opts: Record<string, OptionValue> = Object.fromEntries((profile.options ?? []).map((item) => {
    const input = settings.parameters?.[item.key];
    const valid = item.type === "number"
      ? typeof input === "number" && Number.isFinite(input) && input >= (item.min ?? 0) && input <= (item.max ?? 100)
      : typeof input === "string" && (item.type === "color" ? /^#[a-f0-9]{6}$/i.test(input)
        : item.type === "select" ? item.values?.includes(input) : input.length <= 200);
    return [item.key, valid ? input ?? item.default : item.default];
  }));
  const n = (key: string) => Number(opts[key]);
  const s = (key: string) => String(opts[key]);
  const ink = settings.tint ?? clip.color;
  const accent = typeof opts.accent === "string" ? opts.accent : "#f2d296";
  let size = Math.max(1, height * clip.fontSize / 100 * pose.scale / 100);
  const family = id === 96 ? "'Segoe Script', 'Lucida Handwriting', cursive"
    : titleFont(clip.textVisual?.font);
  const useFont = (fontSize: number) => { ctx.font = `650 ${fontSize}px ${family}`; };
  if (settings.id === "vector-shape") {
    const ratio = clamp((time - delay) * speed / profile.seconds);
    const entrance = 1 - (1 - ratio) ** 3 * strength;
    ctx.save();
    ctx.translate(width * (.5 + pose.x / 100), height * (.5 + pose.y / 100));
    ctx.rotate(pose.rotation * PI / 180);
    ctx.scale(pose.scale / 100, pose.scale / 100);
    ctx.globalAlpha = opacityAt(clip, time);
    paintVector(ctx, opts, ink, clamp(entrance), clamp(time / Math.max(.001, clip.length)));
    ctx.restore();
    return;
  }
  if (settings.id === "animated-background") {
    paintAnimatedBackground(ctx, s("mode"), time, n("period"), accent, opacityAt(clip, time));
    return;
  }
  if (settings.id === "timeline-generator") {
    const progress = clamp(time / Math.max(.001, clip.length - .05));
    const mode = s("mode");
    const value = mode === "Countdown" ? progress === 1 ? 0 : Math.max(0, Math.ceil(clip.length - time))
      : mode === "Progress ring" ? Math.round(progress * 100)
      : Math.round(mix(n("from"), n("to"), progress));
    ctx.save();
    ctx.translate(width * (.5 + pose.x / 100), height * (.5 + pose.y / 100));
    ctx.rotate(pose.rotation * PI / 180);
    ctx.globalAlpha = opacityAt(clip, time);
    if (mode === "Progress ring") {
      const radius = Math.min(width, height) * .14 * pose.scale / 100;
      ctx.lineWidth = Math.max(1, radius * .085);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, tau);
      ctx.strokeStyle = "#ffffff55";
      ctx.stroke();
      if (progress > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, radius, -PI/2, -PI/2 + tau * progress);
        ctx.strokeStyle = accent;
        ctx.stroke();
      }
      size = Math.min(size, radius * .65);
    }
    useFont(size);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = ink;
    ctx.fillText(mode === "Progress ring" ? `${value}%` : String(value), 0, 0, width * .86);
    ctx.restore();
    return;
  }
  const bounds = width * .86;
  ctx.save();
  if (clip.textVisual?.plate) {
    ctx.fillStyle = clip.textVisual.plate;
    ctx.fillRect(0,0,width,height);
  }
  ctx.translate(width * (.5 + pose.x / 100), height * (.5 + pose.y / 100));
  ctx.rotate(pose.rotation * PI / 180);
  ctx.globalAlpha = opacityAt(clip, time);
  useFont(size);
  const runs = profile.unit === "block" ? text.split("\n") : wordTokens(text);
  const longest = Math.max(...runs.map((line) => ctx.measureText(line).width));
  if (longest > bounds) {
    size *= bounds / longest;
    useFont(size);
  }
  const units = layout(ctx,text,profile.unit,size,bounds);
  const align = clip.textVisual?.align;
  if (align && align !== "center") {
    const rows = new Map<number, { left: number; right: number }>();
    for (const glyph of units) {
      const left = glyph.x - glyph.width / 2;
      const right = glyph.x + glyph.width / 2;
      const row = rows.get(glyph.row);
      rows.set(glyph.row, row ? { left: Math.min(row.left, left), right: Math.max(row.right, right) } : { left, right });
    }
    const left = Math.min(...[...rows.values()].map((row) => row.left));
    const right = Math.max(...[...rows.values()].map((row) => row.right));
    for (const glyph of units) {
      const row = rows.get(glyph.row)!;
      glyph.x += align === "left" ? left - row.left : right - row.right;
    }
  }
  const count = units.length;
  if (!count) { ctx.restore(); return; }
  const left = Math.min(...units.map((g) => g.x - g.width / 2));
  const right = Math.max(...units.map((g) => g.x + g.width / 2));
  const top = Math.min(...units.map((g) => g.y)) - size * .62;
  const bottom = Math.max(...units.map((g) => g.y)) + size * .62;
  const duration = (!originalPreset && id === 23 ? n("cycle") / 30 : profile.seconds) / speed;
  const stagger = settings.stagger ?? profile.stagger;
  const holdStart = Math.max(0, clip.length - .5);
  const total = duration + delay + (id === 25 ? 0 : stagger * (count - 1));
  const fit = Math.min(1, holdStart / total);
  const exiting = profile.phase === "exit" || (id === 94 && s("direction") === "Disperse");
  const start = exiting ? clip.length - fit * total : 0;
  const age = time - start - delay * fit;
  const ended = age >= (total - delay) * fit;
  const loop = profile.phase === "loop" && time < holdStart && age >= 0;
  const loopTime = Math.max(0,age-Math.max(0,time-holdStart));
  const progress = fit <= 0 ? (exiting ? 0 : 1) : clamp(age / (duration * fit));
  const eased = easeTitle(progress, profile.ease);
  const phase = (i: number) => {
    if (!fit) return exiting ? 0 : 1;
    const rank = orderIndex(settings, i, count);
    if (id === 25) {
      const offset = (settings.order && settings.order !== "random" ? rank / count : noise(i, seed)) * .71;
      return clamp((progress - offset) / .29);
    }
    return clamp((age - rank * stagger * fit) / (duration * fit));
  };

  function draw(glyph: Glyph, p: Pose = {}) {
    const alpha = clamp(mix(1, p.alpha ?? 1, strength));
    if (alpha <= .001) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(glyph.x + (p.x ?? 0) * strength, glyph.y + (p.y ?? 0) * strength);
    ctx.rotate((p.turn ?? 0) * strength);
    ctx.transform(mix(1,p.sx ?? 1,strength), (p.skew ?? 0) * strength, 0, mix(1,p.sy ?? 1,strength), 0, 0);
    if (p.blur && strength) ctx.filter = `blur(${p.blur * strength}px)`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = p.color ?? ink;
    if (p.glow) {
      ctx.shadowColor = p.glow;
      ctx.shadowBlur = size * .36;
    }
    if (p.outlineOnly || p.stroke || clip.textOutline) {
      ctx.lineWidth = p.stroke ?? size * .063;
      ctx.lineJoin = "round";
      ctx.strokeStyle = p.outlineOnly || p.glow ? (p.color ?? ink) : "#0b0b13";
      ctx.strokeText(p.text ?? glyph.text,0,0);
    }
    if (!p.outlineOnly) ctx.fillText(p.text ?? glyph.text,0,0);
    ctx.restore();
  }
  const drawAll = (p: Pose = {}) => units.forEach((glyph) => draw(glyph,p));
  const center: Glyph = { text, x: 0, y: 0, width: right-left, row: 0 };
  if (clip.textBox && ![35,51,59,98].includes(id))
    box(ctx,left-size*.18,top-size*.05,right-left+size*.36,bottom-top+size*.1,size*.15,clip.textVisual?.boxColor ?? "#171720d9");
  if (!strength) { drawAll(); ctx.restore(); return; }
  if (originalPreset) {
    paintOriginalTitle({ ctx, id, glyphs: units, size, ink, px, time, age, progress: eased, width, height,
      left, right, top, bottom, text, numeric: n, option: s, draw });
    ctx.restore();
    return;
  }

  function reveal(glyph: Glyph, p: number, direction: string, travel: number) {
    ctx.save();
    intersect(ctx,glyph.x-glyph.width*.53,glyph.y-size*.58,glyph.width*1.06,size*1.16);
    const delta = (1-p)*travel;
    draw(glyph,{ alpha: p === 0 ? 0 : 1, x: direction === "Left" ? delta : direction === "Right" ? -delta : 0,
      y: direction === "Down" ? -delta : direction === "Up" ? delta : 0 });
    ctx.restore();
  }

  function sparks(amount: number, travel: number, t: number, color: string, x=0, y=0, fall=0) {
    if (t <= 0 || t >= 1 || !amount) return;
    ctx.save();
    ctx.fillStyle = color;
    for (let j=0;j<amount;j++) {
      const a = noise(j,seed) * tau;
      const r = travel * t * (.2+.8*noise(j+amount,seed));
      const radius = size * (.016 + .052 * noise(j+90,seed)) * (1-t*.72);
      ctx.globalAlpha = opacityAt(clip,time) * (1-t) * strength;
      ctx.beginPath();
      ctx.arc(x+Math.cos(a)*r,y+Math.sin(a)*r+t*t*fall,radius,0,tau);
      ctx.fill();
    }
    ctx.restore();
  }

  if (id >= 47 && id <= 60) {
    const words = profile.unit === "word" ? units : layout(ctx,text,"word",size,bounds);
    const cues = timingForWords(clip,words);
    let index = -1;
    for (let i = 0; i < cues.length && cues[i][0] <= time; i++) index = i;
    const active = Math.max(0, index);
    const [wordStart, wordEnd] = cues[active] ?? [0,clip.length];
    const spoken = index >= 0 && time < wordEnd;
    const local = Math.max(0,time-wordStart);
    const chosen = words[active] ?? center;
    if (id === 49 || id === 50) {
      const group = id === 49 ? 1 : n("words");
      const first = active - active % group;
      const phrase = words.slice(first,first+group).map((g)=>g.text).join(" ");
      const p = clamp((time-(cues[first]?.[0] ?? 0)) / duration);
      const scale = mix(.64,1,back(p)) * (id === 49 ? n("size")/100 : 1);
      draw({...center,text:phrase},{sx:scale,sy:scale,alpha:index < 0 ? 0 : 1});
    } else if (id >= 58) {
      const progress = clamp(time / duration);
      if (id === 58) {
        const swell = 1 + clamp(time / Math.max(clip.length,.1))*.05;
        drawAll({ sx:swell,sy:swell,alpha:clamp((clip.length-time)/.1) });
      } else {
        const previous = timing.previous;
        const previousY = -size * (1.2 + eased*.55);
        if (previous) draw({...center,text:previous},{y:previousY,alpha:id===60 ? mix(1,n("dim")/100,progress) : .54});
        if (id === 59) {
          const bubble = { Midnight:"#243143", Violet:"#40325d", Paper:"#e7d9c8" }[s("bubble")] ?? "#243143";
          const shift = (1-eased)*size*.92;
          box(ctx,left-size*.24,top+shift-size*.14,right-left+size*.48,bottom-top+size*.28,size*.28,bubble);
          drawAll({y:shift,alpha:progress,color:s("bubble")==="Paper"?"#21212b":ink});
        } else drawAll({ y:(1-eased)*size*.85,alpha:progress });
      }
    } else {
      if (id === 51 && spoken) {
        const last = words[Math.max(0,active-1)] ?? chosen;
        const p = easeTitle(clamp(local / duration),"smooth");
        const x = mix(last.x,chosen.x,p), y=mix(last.y,chosen.y,p);
        const w = mix(last.width,chosen.width,p)+size*.28;
        box(ctx,x-w/2,y-size*.52,w,size*1.04,n("radius")*px,accent);
      }
      const keywords = new Set(["new","best","free","today","important","look","create","now","never","always","win","great","idea"]);
      const palette = s("palette")==="Pastel" ? ["#ffe89c","#bbf1d6","#ffc8c1"]
        : s("palette")==="Contrast" ? ["#fff237","#3cff92","#ff4d6e"] : ["#ffc857","#6bd3a7","#ff6c73"];
      words.forEach((g,i) => {
        const live = i === active && spoken;
        const beat = pulse(local/duration);
        const clean = g.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
        const emphasized = keywords.has(clean) || /[!?]|^[\p{Lu}]{3,}$/u.test(g.text)
          || (id===55 && clean.length>=6 && !["because","should","really","something","different"].includes(clean));
        const p: Pose = {};
        if (id===47) p.color = i <= index ? accent : "#ffffff";
        if (id===48 && live) { p.color=accent; p.sx=p.sy=1+(n("scale")/100-1)*Math.max(0,1-local/duration); }
        if (id===51 && live) p.color="#18151a";
        if (id===53 && live) p.y=-n("height")*px*beat;
        if (id===55) p.color=emphasized && i<=index ? palette[i%3] : "#ffffff";
        if (id===56 && time>=cues[i][0] && time<cues[i][1]+.22) {
          const glow=clamp((cues[i][1]+.22-time)/.22);
          draw(g,{color:accent,glow:accent,stroke:size*.027,outlineOnly:true,alpha:glow});
        }
        if (id===57 && live && emphasized && local<3/30) p.x=(noise(Math.floor(local*30),seed)-.5)*2*n("shake")*px;
        draw(g,p);
      });
      if (id===52 && spoken) {
        const length = chosen.width*clamp(local/duration);
        box(ctx,chosen.x-chosen.width/2,chosen.y+size*.53,length,Math.max(1,n("thickness")*px),1,accent);
      }
      if (id===54 && index>=0 && local<.6 && /[!?]|great|happy|love|hello|idea|win|wow|yes/i.test(chosen.text)) {
        const glyph = s("emoji")==="Celebration" ? "🎉" : s("emoji")==="Reactions" ? "😮"
          : /love|happy/i.test(chosen.text) ? "💛" : /idea/i.test(chosen.text) ? "💡" : "✨";
        const a=pulse(local/.6);
        draw({...chosen,text:glyph,x:chosen.x+chosen.width*.5+size*.62},{sx:a,sy:a,alpha:a});
      }
    }
    ctx.restore(); return;
  }

  if ([39,40,45,61,62,64,65,69,70,71,74,75,76,80,81,82,86,90,94,95,98,99].includes(id)) {
    switch (id) {
      case 39: {
        const entries=[...s("alternatives").split(",").map((word)=>word.trim()).filter(Boolean),text];
        const pos=eased*(entries.length-1);
        const i=Math.min(entries.length-1,Math.floor(pos)), fractional=fract(pos);
        ctx.save(); intersect(ctx,left-size,-size*.64,right-left+size*2,size*1.28);
        draw({...center,text:entries[i]},{y:-fractional*size*1.28});
        if (i+1<entries.length) draw({...center,text:entries[i+1]},{y:(1-fractional)*size*1.28});
        ctx.restore(); break;
      }
      case 40: {
        const shown=units.filter((_,i)=>phase(i)>0);
        shown.forEach((g,i)=>draw({...g,x:0,y:0},{y:(i-(shown.length-1)/2)*size*n("spacing")/100,
          sy:.65+.35*phase(units.indexOf(g)),alpha:phase(units.indexOf(g))}));
        break;
      }
      case 45: {
        const scales=units.map((_,i)=>Math.max(0,back(phase(i))));
        let y=-scales.reduce((sum,v)=>sum+v,0)*size*.61;
        units.forEach((g,i)=>{
          const h=scales[i]*size*1.22;
          if (h>0) draw({...g,y:0},{y:y+h/2,sy:scales[i]});
          y+=h;
        });
        break;
      }
      case 61: {
        const bpm = 60 / n("bpm");
        const beatTime = timing.beats?.reduce<number | undefined>((last,at) => at <= time ? at : last,undefined);
        const since = s("beat")==="Audio peaks" && timing.beats?.length
          ? (beatTime===undefined ? Infinity : time-beatTime) : fract(Math.max(0,age)/bpm)*bpm;
        const scale=1+(loop ? .30*(1-easeTitle(clamp(since/duration),"out")) : 0);
        drawAll({sx:scale,sy:scale}); break;
      }
      case 62: {
        const hit=clamp((progress-.56)/.44);
        const spread=(1-easeTitle(clamp(progress/.56),"in"))*width*.6;
        const shake=(1-hit)*Math.sin(hit*42)*size*.12*(progress>.56?1:0);
        units.forEach((g,i)=>draw(g,{x:(i<count/2 ? -1:1)*spread+shake,alpha:progress===0?0:1}));
        sparks(n("sparks"),size*2.3,hit,"#ffd589"); break;
      }
      case 64: {
        const period=(right-left)+n("gap")*px;
        if (period<1) { drawAll(); break; }
        const shift=(loopTime*n("pixels")*px*speed)%period;
        const repeatCount=Math.min(28,Math.ceil(width/period)+1);
        for (let i=-repeatCount;i<=repeatCount;i++) drawAll({x:i*period-shift});
        break;
      }
      case 65: {
        const radius=n("radius")*px;
        units.forEach((g,i)=>{
          const a=loopTime*tau/duration+i*tau/count;
          draw({...g,x:0,y:0},{x:Math.cos(a)*radius,y:Math.sin(a)*radius*.72,sx:1+Math.sin(a)*.13,sy:1+Math.sin(a)*.13});
        });
        break;
      }
      case 69: {
        const depth = n("depth")*px*eased;
        const angle=n("light")*PI/180;
        ctx.save(); intersect(ctx,-width,-height,width*2,height+size*.59);
        const y=(1-eased)*size*1.4;
        for(let j=10;j>0;j--) drawAll({x:Math.cos(angle)*depth*j/10,y:y+Math.sin(angle)*depth*j/10,color:j>4?"#343049":"#685973"});
        drawAll({y,alpha:progress===0?0:1}); ctx.restore(); break;
      }
      case 70: {
        const r=n("radius")*px;
        const cylinder=units.map((g,i)=>{
          const a=loopTime*tau/duration+i*tau/count;
          return {g,a,z:Math.cos(a)};
        }).sort((a,b)=>a.z-b.z);
        for (const {g,a,z} of cylinder)
          draw({...g,x:0,y:0},{ x:Math.sin(a)*r,y:-.17*z*r,sx:Math.max(.06,Math.abs(z))*(.78+.22*z),
            sy:.78+.22*z,alpha:.56+.44*z,blur:(1-z)*size*.025 });
        break;
      }
      case 71: {
        const p=eased, approach=clamp(p/.58), coast=clamp((p-.58)/.42);
        const scale=p<.58 ? mix(.08,6.2,approach**2) : mix(6.2,1,easeTitle(coast,"out"));
        const path=s("path");
        drawAll({sx:scale,sy:scale,turn:(1-p)*(path==="Arc"?pulse(p)*.68:path==="Diagonal"?-.18:0),
          x: path==="Straight"?0:pulse(p)*width*.13,alpha:p<.58?1-.65*pulse(approach):mix(.35,1,coast)});
        break;
      }
      case 74: {
        const cycle=duration+n("pause"), step=Math.floor(loopTime/cycle);
        const v=easeTitle(clamp((loopTime%cycle-n("pause"))/duration),"smooth");
        const side = Math.max(size, Math.min(width*.45,units[step%count].width)*.55);
        for (let face=0;face<2;face++) {
          const angle=(v-face)*PI/2;
          const cosine=Math.cos(angle);
          const word=units[(step+face)%count];
          draw({...word,x:0,y:0},{x:-Math.sin(angle)*side,sx:Math.max(.025,cosine),sy:.85+.15*cosine,
            skew:.17*Math.sin(angle),alpha:cosine});
        }
        break;
      }
      case 75: {
        const depth=n("depth")*px;
        const swing=Math.sin(loopTime*tau/duration);
        for(let j=5;j>0;j--) drawAll({x:swing*depth*j/4,y:j*depth*.19,sx:1-j*.025,sy:1-j*.025,
          alpha:.24+j*.055,color:["#423b61","#53517f","#52628c","#6668a0","#877db5"][j-1]});
        drawAll(); break;
      }
      case 76: {
        for (let j=7;j>0;j--) drawAll({x:j*size*.023,y:j*size*.029,color:"#333a49"});
        const gradient=ctx.createLinearGradient(0,-size*.55,0,size*.64);
        gradient.addColorStop(0,"#eef5fc"); gradient.addColorStop(.37,s("metal")); gradient.addColorStop(.50,"#33485e");
        gradient.addColorStop(.66,"#f3f4f7"); gradient.addColorStop(1,s("metal"));
        ctx.save();
        ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=gradient;
        units.forEach((g)=>ctx.fillText(g.text,g.x,g.y));
        if (progress>0 && progress<1) {
          const x=mix(left-size,right+size,eased);
          intersect(ctx,x-size*.2,top,size*.4,bottom-top);
          drawAll({color:"#fffdf1",glow:"#ffffff",alpha:.7});
        }
        ctx.restore();break;
      }
      case 80:
      case 81: {
        if (progress===1 || progress===0) { drawAll(); break; }
        const bands=n("bands"), h=(bottom-top)/bands, k=Math.floor(age*30);
        for(let j=0;j<bands;j++) {
          const shift=(noise(j+k*73,seed)-.5)*size*.68*(1-progress);
          const depth=id===81 ? (noise(j+k+31,seed)-.5)*n("depth")*px*(1-progress) : 0;
          ctx.save(); intersect(ctx,-width,top+j*h,width*2,h+.15);
          if(id===81) {
            drawAll({x:shift-size*.047,color:"#f73968",alpha:.66});
            drawAll({x:shift+size*.047,color:"#37e8f7",alpha:.66});
          }
          drawAll({x:shift,y:depth,sx:1+depth/Math.max(1,width)});ctx.restore();
        }
        break;
      }
      case 82:
      case 86: {
        const density=n("density"), step=(right-left+size*.2)/density;
        const letters=id===82?"01":"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        const green=id===82?"#9de6eb":"#3eff90";
        const edge=mix(left-size*.12,right+size*.18,progress);
        ctx.save(); intersect(ctx,-width,-height,width+edge,height*2);drawAll();ctx.restore();
        if(progress<1) {
          useFont(size*.34);
          for(let i=0;i<density;i++) {
            const x=left+i*step;
            if(x<edge || x>edge+width*.47) continue;
            const offset=fract(progress*3.2+noise(i,seed));
            for(let row=0;row<4;row++) draw({text:letters[Math.floor(noise(i*31+row+Math.floor(age*30),seed)*letters.length)],
              x,y:top-size+offset*size*3.4-row*size*.35,row:0,width:step},{color:green,alpha:Math.max(.1,.92-row*.18)});
          }
          useFont(size);
        }
        break;
      }
      case 90: {
        const x=mix(left-size,right+size,eased);
        ctx.save();intersect(ctx,-width,-height,width+x,height*2);drawAll();ctx.restore();
        if(progress>0 && progress<1) {
          ctx.save();
          ctx.globalAlpha*=pulse(progress)*.86;
          const radius=Math.max(size,width*.15);
          const light=ctx.createRadialGradient(x,0,0,x,0,radius);
          light.addColorStop(0,"#ffffff");light.addColorStop(.11,accent);light.addColorStop(1,"#00000000");
          ctx.translate(x,0);ctx.scale(1,.11);
          ctx.fillStyle=light;
          ctx.fillRect(-radius*2,-radius,radius*4,radius*2);
          ctx.restore(); sparks(10,size*1.8,progress,accent,x,0);
        }
        break;
      }
      case 94: {
        const p=exiting?1-eased:eased;
        drawAll({alpha:p,blur:(1-p)*size*.27,y:(1-p)*size*.32});
        if(p>0 && p<1) {
          for(let i=0;i<Math.round(n("density")*.34);i++){
            const x=mix(left-size*.3,right+size*.3,noise(i,seed))+Math.sin(p*6+i)*size*.25;
            const y=top+noise(i+90,seed)*(bottom-top+size*.6)-p*size*.71;
            const radius=size*(.22+.53*noise(i+19,seed));
            const cloud=ctx.createRadialGradient(x,y,0,x,y,radius);
            cloud.addColorStop(0,"#b4bac480");cloud.addColorStop(1,"#a0a3ab00");
            ctx.save();ctx.globalAlpha*=pulse(p)*.24;ctx.fillStyle=cloud;
            ctx.fillRect(x-radius,y-radius,2*radius,2*radius);ctx.restore();
          }
        }
        break;
      }
      case 95: {
        const y=mix(bottom+size*.12,top-size*.15,progress);
        ctx.save();intersect(ctx,-width,-height,2*width,height+y);drawAll();ctx.restore();
        if(progress>0 && progress<1) {
          const flame=size*n("flame")/100;
          for(let j=0;j<28;j++) {
            const x=mix(left,right,j/27);
            const h=flame*(.18+.82*noise(j+Math.floor(age*26)*38,seed));
            const heat=ctx.createRadialGradient(x,y-h*.25,0,x,y-h*.25,Math.max(.01,h));
            heat.addColorStop(0,"#ffedb5");heat.addColorStop(.25,"#ff8c29");heat.addColorStop(1,"#f7490000");
            ctx.fillStyle=heat;ctx.fillRect(x-h,y-h*1.5,h*2,h*2);
          }
          sparks(18,flame*2.4,progress,"#ffc27c",0,y,-flame*3.2);
        }
        break;
      }
      case 98: {
        const p=eased;
        ctx.save();ctx.translate(0,(1-p)*size*.55);ctx.scale(1,Math.max(.14,p));
        ctx.shadowColor="#0009";ctx.shadowBlur=size*.22;ctx.shadowOffsetY=size*.17;
        box(ctx,left-size*.25,top-size*.15,right-left+size*.5,bottom-top+size*.3,size*.24,s("sticker"));
        ctx.shadowBlur=0;ctx.shadowOffsetY=0;
        if (p<1) {
          const edge=mix(top,bottom,p);
          const curl=ctx.createLinearGradient(0,edge-size*.19,0,edge+size*.26);
          curl.addColorStop(0,"#ffffff00");curl.addColorStop(.5,"#fffeebcc");curl.addColorStop(1,"#8c4d4800");
          ctx.fillStyle=curl;ctx.fillRect(left-size*.25,edge-size*.19,right-left+size*.5,size*.45);
        }
        drawAll({color:"#282230",alpha:p});ctx.restore();break;
      }
      case 99: {
        if(progress===0){drawAll();break;}
        if(progress>=1)break;
        const cuts=Math.round(mix(17,4,n("shards")/100));
        const dx=(right-left+size*.14)/cuts,dy=(bottom-top)/3;
        for(let i=0;i<cuts;i++) for(let j=0;j<3;j++){
          const x=left-size*.07+dx*i,y=top+dy*j;
          const d=(i+j*cuts), spot=noise(d,seed);
          ctx.save();
          ctx.translate(x+(spot-.5)*size*progress*2.9,y+size*progress**2*(1.1+spot*2.7));
          ctx.rotate((spot-.5)*progress*2.7);
          ctx.translate(-x,-y);
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx,y+dy*.15);ctx.lineTo(x+dx*.8,y+dy);ctx.lineTo(x,y+dy*.88);ctx.clip();
          drawAll({alpha:(1-progress)**.8});ctx.restore();
        }
        break;
      }
    }
    ctx.restore(); return;
  }

  const speechCues = id === 31 && s("sync")==="Speech" ? timingForWords(clip,units) : undefined;
  const accents=["#fae0b2","#f6bb9c","#8bc5bf","#dbafea","#c5d9fa"];
  units.forEach((g,i) => {
    const beat = id === 37 ? timing.beats?.[i] : undefined;
    const raw = speechCues ? clamp((time-speechCues[i][0])/duration)
      : beat !== undefined && beat + duration < holdStart ? clamp((time-beat)/duration) : phase(i);
    const v = easeTitle(raw,profile.ease);
    const t = 1-v;
    const p: Pose = {};
    switch(id) {
      case 10: p.x=g.x*n("spacing")/100*t;p.alpha=v;break;
      case 20: p.y=-n("height")*px*t;p.alpha=raw>0?1:0;break;
      case 21: p.sx=p.sy=Math.max(0,back(raw,n("overshoot")*11/100));p.alpha=clamp(raw*12);break;
      case 22: p.y=loop?Math.sin(age*tau/duration-i*tau/n("wavelength"))*n("height")*px*clamp((holdStart-time)/.24):0;break;
      case 23: {
        if(raw<1){
          const alphabet=s("alphabet")==="Numbers"?"0123456789":s("alphabet")==="Symbols"?"@#%&+*?{}<>":"ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
          p.text=alphabet[Math.floor(noise(i*37+Math.floor(age*30),seed)*alphabet.length)];
          p.alpha=raw>0?.85:0;
        }
        break;
      }
      case 24: {
        const a=t*tau,c=Math.cos(a);
        p.sx=s("axis")==="Vertical"?c:1;p.sy=s("axis")==="Horizontal"?c:1;
        p.skew=Math.sin(a)*.24;p.alpha=clamp(raw*6);break;
      }
      case 25: p.alpha=v;break;
      case 26: reveal(g,v,s("direction"),size*1.2);return;
      case 27: p.y=-size*(1-bounce(raw))*1.5-size*Math.max(0,Math.sin((raw-.48)*tau))*n("bounce")/100*t;p.alpha=raw>0?1:0;break;
      case 28: p.x=g.x*((n("spread")/100-1)*t+Math.sin(raw*4*PI)*t*.45);break;
      case 29: case 38: p.blur=n("blur")*px*t;p.alpha=mix(.16,1,v);break;
      case 30: p.turn=(noise(i,seed)-.5)*2*n("angle")*PI/180*Math.cos(raw*10)*t*t;p.alpha=clamp(raw*5);break;
      case 31: p.sx=p.sy=Math.max(0,back(raw));p.alpha=clamp(raw*9);break;
      case 32: case 41: reveal(g,v,"Up",size*1.24);return;
      case 33: p.y=-n("height")*px*(1-bounce(raw));p.sy=1-.21*pulse(clamp((raw-.35)/.35));p.alpha=raw>0?1:0;break;
      case 34: p.alpha=.2+.8*v;break;
      case 35: {
        const pad=n("padding")*px;
        const w=(g.width+2*pad)*v;
        box(ctx,g.x-g.width/2-pad,g.y-size*.53,w,size*1.06,size*.065,accent);
        p.color=v>.25?"#201820":ink;break;
      }
      case 36: case 43: p.sy=Math.cos(t*PI/2);p.y=(1-p.sy)*size*.53;p.skew=Math.sin(t*PI/2)*.07;p.alpha=raw>0?1:0;break;
      case 37: {
        const k=clamp(raw/.58);p.sx=p.sy=2-k*k;
        p.x=Math.sin(raw*37)*n("shake")*px*(1-raw)*Number(raw>.53);p.alpha=clamp(raw*12);break;
      }
      case 68: {
        const remaining=1-back(raw);
        const direction=i%4;
        p.x=(direction<2?0:direction===2?-1:1)*width*.43*remaining;
        p.y=(direction>1?0:direction===0?-1:1)*height*.48*remaining;
        if(s("layout")==="Staggered") p.y=(p.y??0)+(i%2?1:-1)*size*.43;
        if(s("layout")==="Columns") { p.x+=(i%2?1:-1)*size*1.4-g.x;p.y=(p.y??0)+(Math.floor(i/2)-(count-1)/4)*size*1.13; }
        p.alpha=clamp(raw*6);break;
      }
      case 73: p.sx=Math.cos(t*n("spin")*PI/180);p.sy=Math.cos(t*n("spin")*.68*PI/180);p.skew=Math.sin(t*tau)*.4;p.alpha=clamp(raw*6);break;
      case 77: p.x=(noise(i,seed)-.5)*n("drift")*px*t;p.y=Math.sin(i+raw*6)*n("drift")*px*t;
        p.turn=Math.sin(i+raw*4)*PI/12*t;p.sx=p.sy=.68+.32*v;p.alpha=clamp(raw*6);break;
      case 78: {
        const puff=n("puff")/100;
        const scale=Math.max(.15,back(raw,1.9+puff));
        if(raw<1){
          draw(g,{sx:scale*(1.02+.03*puff),sy:scale*1.03,y:size*.055,color:"#9a6478",alpha:clamp(raw*7)});
          draw(g,{sx:scale*.92,sy:scale*.95,y:-size*.037,color:"#fff1d8",alpha:clamp(raw*4)});
        }
        p.sx=scale;p.sy=scale*(1+.094*Math.sin(raw*20)*(1-raw)*puff);p.alpha=clamp(raw*7);break;
      }
      case 84: {
        const f=Math.floor(age*30);
        const symbols="#@*?:+%&";
        if(loop && f%6<2 && noise(i+Math.floor(f/6)*13,seed)<n("corruption")/100)
          p.text=symbols[(i+Math.floor(f/6))%symbols.length];
        break;
      }
      case 91: case 96: case 97: {
        const trace=clamp(progress*count-i);
        if(trace<=0)return;
        if(trace<1) {
          const style=id===91?"laser":id===96?"ink":"chalk";
          const pressure=id===96?Math.max(1,n("brush")*px)*(.76+.24*pulse(trace)):size*.17;
          const tip=drawTitleTrace(ctx,g.text,g.x,g.y,family,size,trace,id===91?accent:ink,style,pressure);
          if (tip && id===91) {
            box(ctx,tip.x-size*.018,tip.y-size*.025,size*.05,size*.05,size*.024,"#ffffff");
            sparks(5,size*.36,trace,accent,tip.x,tip.y);
            if(trace>.85) draw(g,{alpha:(trace-.85)/.15});
          } else if (tip && id===97) sparks(Math.round(n("roughness")*.24),size*.55,trace,"#eee7d5",tip.x,tip.y);
          return;
        }
        break;
      }
      case 93: {
        const wave=pulse(progress), viscosity=n("viscosity")/100;
        p.x=Math.sin(i*.6+age*15)*size*.18*wave*viscosity;
        p.y=Math.cos(i*.71+age*12)*size*.38*wave*viscosity;
        p.sx=1+Math.cos(i+age*10)*.26*wave*viscosity;
        p.sy=1+Math.sin(i+age*11)*.36*wave*viscosity;
        p.skew=.24*wave*Math.sin(i+age*7)*viscosity;
        break;
      }
      case 100: {
        const q=clamp(progress*1.4-i/(count*2.5));
        if(q<=0)return;
        const layers=n("layers");
        for(let j=layers-1;j>=1;j--)draw(g,{color:accents[(i+j)%accents.length],x:j*size*.035*q,
          y:j*size*.032*q,sx:back(q),sy:back(q),alpha:q});
        p.sx=p.sy=back(q);p.alpha=q;break;
      }
      case 101: {
        // Color Shift Glow (fKNDlT5JbTY)
        const hue=(age*95*(n("shift")/75)+i*22)%360;
        const glow=`hsl(${Math.round(hue)}, 95%, 58%)`;
        draw(g,{color:"#0b1018",x:size*.045,y:size*.055,alpha:.72});
        draw(g,{color:glow,sx:1.06,sy:1.06,alpha:.36});
        p.color=`hsl(${Math.round(hue)}, 92%, 70%)`;
        break;
      }
      case 102: {
        // Gravity Multi-Bounce (fKNDlT5JbTY)
        const q=clamp(progress*1.25-i/(count*4));
        if(q<=0)return;
        const b=Math.max(2,Math.round(n("bounces")));
        const ph=q*b, idx=Math.min(b-1,Math.floor(ph)), u=ph-idx;
        const amp=.48**idx;
        const hgt=idx===0?(1-u*u)*amp:4*u*(1-u)*amp;
        p.y=-size*1.85*hgt;
        p.alpha=clamp(q*8);
        break;
      }
      case 103: {
        // Manga Glitch Impact (8iUsXyzROCA)
        const q=clamp(progress);
        const power=(1-q)*n("glitch")/100;
        const kick=Math.sin(q*34+i*5)*size*.16*power;
        draw(g,{color:"#ff2f68",x:kick+size*.05*power,y:-size*.02*power,alpha:.75*power});
        draw(g,{color:"#2ef2ff",x:-kick-size*.05*power,y:size*.02*power,alpha:.75*power});
        p.sx=p.sy=1+.35*(1-q)**2;
        p.x=kick*.4;
        p.alpha=clamp(q*6);
        break;
      }
      default: throw new Error(`Text animation ${settings.id} has no renderer.`);
    }
    if (ended && exiting) p.alpha=0;
    draw(g,p);
  });
  ctx.restore();
}
