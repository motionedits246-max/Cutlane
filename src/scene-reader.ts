import { effectStyleUsesAudio } from "./effect-styles";
import { makeFrameReader } from "./frame-reader";
import { createScenePainter, sampleAnchor, type CutScene } from "./scene-cuts";
import { cutScene } from "./preset-cut-preview";
import { maskAlphaAt, type Mask } from "./mask";
import { animationScale, looks, opacityAt, poseAt, type CutTransition, type Project, type RenderClip } from "./model";
import { audioAt } from "./timeline-signal";

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function findCutSource(layers: RenderClip[], incoming: RenderClip) {
  const from=incoming.cut?.from;
  return layers.find((layer)=>layer.clip.id===from && layer.track.id===incoming.track.id && layer.groups.length===incoming.groups.length
    && layer.groups.every((group,i)=>group.id===incoming.groups[i].id)
    && Math.abs(layer.clip.start+layer.clip.length-incoming.clip.start-
      (incoming.cut?.centered ? 0 : incoming.cut?.duration ?? 0)) < .003);
}

function makeCanvas(w:number,h:number) {
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
  return canvas.getContext("2d",{willReadFrequently:true})!;
}

function drawClip(output: Context, reader: ReturnType<typeof makeFrameReader>, entry: RenderClip, at: number, opaque = false) {
  const {clip}=entry;
  const {width:w,height:h}=output.canvas;
  const pose=poseAt(clip,at);
  const temp=reader.picture;
  const scale=pose.scale*animationScale(clip,at)/100;
  output.clearRect(0,0,w,h);
  if (opaque) { output.fillStyle = "#000"; output.fillRect(0, 0, w, h); }
  output.save();
  output.translate(w*(.5+pose.x/100),h*(.5+pose.y/100));output.rotate(pose.rotation*Math.PI/180);
  output.scale(scale*(clip.flipX?-1:1),scale*(clip.flipY?-1:1));
  const inset=(clip.crop ?? 0)/100;
  if(inset) {
    output.beginPath();output.rect(w*(inset-.5),h*(inset-.5),w*(1-2*inset),h*(1-2*inset));output.clip();
  }
  output.globalAlpha=opacityAt(clip,at);
  const css=[looks.find((look)=>look.id===clip.look)?.css,
    clip.exposure?`brightness(${1+clip.exposure*.005})`:null,
    clip.contrast?`contrast(${1+clip.contrast*.008})`:null,
    clip.saturation?`saturate(${1+clip.saturation*.01})`:null].filter(Boolean);
  if(css.length) output.filter=css.join(" ");
  output.drawImage(temp,-w/2,-h/2,w,h);
  output.restore();
  const masks=clip.masks;
  if(masks?.some((mask)=>mask.enabled)) {
    const frame=output.getImageData(0,0,w,h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) frame.data[(y*w+x)*4+3]*=maskAlphaAt(masks,at,x/w,y/h,w,h);
    output.putImageData(frame,0,0);
  }
}

function contour(mask: Mask | undefined, age: number,w:number,h:number) {
  if (!mask) return [];
  return Array.from({length:40},(_,i)=>{
    const angle=i*2*Math.PI/40;
    const x=.5+mask.x/100,y=.5+mask.y/100,c=Math.cos(angle),s=Math.sin(angle);
    let left=0,right=1.45;
    for(let round=0;round<12;round++){
      const r=(left+right)/2;
      if(maskAlphaAt([mask],age,x+r*c,y+r*s,w,h)>=.5) left=r;
      else right=r;
    }
    return left;
  });
}

function musicPhase(project:Project,layers:RenderClip[],time:number) {
  let before=-Infinity,after=Infinity;
  for(const layer of layers){
    const {clip,track}=layer;
    if(track.muted || clip.volume<=0 || time<layer.from || time>=layer.to) continue;
    const beats=project.assets.find(({id})=>id===clip.assetId)?.beats;
    if(!beats?.length) continue;
    const at=clip.source+(time-clip.start)*clip.rate;
    let low=0,high=beats.length;
    while(low<high){
      const pivot=(low+high)>>1;
      if(beats[pivot]<=at) low=pivot+1;
      else high=pivot;
    }
    if(low>0) before=Math.max(before,clip.start+(beats[low-1]-clip.source)/clip.rate);
    if(low<beats.length) after=Math.min(after,clip.start+(beats[low]-clip.source)/clip.rate);
  }
  return Number.isFinite(before) && Number.isFinite(after) && after>before ? (time-before)/(after-before) : undefined;
}

function sourceClocks(scene:string,cut:CutTransition,at:number,p:number,first:RenderClip,second:RenderClip,fps:number) {
  const cap=(time:number,length:number)=>Math.max(0,Math.min(time,length-1/(fps*4)));
  let a=at-first.clip.start,b=at-second.clip.start;
  if(scene==="stutter") {
    const frames=Math.max(2,Math.round(cut.duration*fps));
    const held=[0,0,2,2,2,5,5,7,7,8,8,10,12,12,14,14];
    const tick=Math.max(0,Math.min(15,Math.floor(16*p)));
    const delta=(tick-held[tick])*frames/(16*fps);
    a-=delta;b-=delta;
  }
  if(scene==="speed") {
    // Use the available source handles without moving the edit or changing its audio.
    const run=cut.duration*.5;
    a-=run*.74*Math.pow(Math.max(0,1-2*p),.44)*Math.sin(p*Math.PI);
    b+=run*.87*Math.pow(Math.max(0,2*p-1),.44)*Math.sin(p*Math.PI);
  }
  return [cap(a,first.clip.length),cap(b,second.clip.length)] as const;
}

export function makeSceneReader(project:Project,layers:RenderClip[],incoming:RenderClip,maxSize:number) {
  const outgoing=findCutSource(layers,incoming);
  const cut=incoming.cut;
  const mode=cutScene(cut?.kind);
  const a=project.assets.find(({id})=>id===outgoing?.clip.assetId);
  const b=project.assets.find(({id})=>id===incoming.clip.assetId);
  if(!mode || !outgoing || !a || !b || !cut) return;
  const factor=Math.min(1,maxSize/Math.max(project.width,project.height));
  const w=Math.max(1,Math.round(project.width*factor)),h=Math.max(1,Math.round(project.height*factor));
  const studio = mode.startsWith("studio-");
  if (studio) {
    // A later trim, relink, or duration edit must not silently turn missing handles into held frames.
    const half = cut.duration / 2;
    const outgoingEnd = outgoing.clip.source + (outgoing.clip.length + half) * outgoing.clip.rate;
    const incomingStart = incoming.clip.source - half * incoming.clip.rate;
    if ((a.kind === "video" && outgoingEnd > a.duration + 1e-6) ||
        (b.kind === "video" && incomingStart < -1e-6)) return;
  }
  const readerA=makeFrameReader(a,project.assets,w,h,project.fps,maxSize,false,studio);
  const readerB=makeFrameReader(b,project.assets,w,h,project.fps,maxSize,false,studio);
  const matte=project.assets.find(({id})=>id===cut.matteAsset);
  const matteReader=matte && matte.kind!=="audio"?makeFrameReader(matte,project.assets,w,h,project.fps,maxSize):undefined;
  const first=makeCanvas(w,h),second=makeCanvas(w,h),out=makeCanvas(w,h);
  const paint=createScenePainter(w,h);
  let last:ImageData|undefined;
  const boundary=incoming.clip.start;
  const start=boundary-(cut.centered?cut.duration/2:0);
  const source:CutScene={ target:cut.scene?.target, options:cut.scene?.options };
  const fps=project.fps;
  const warm=["mosh","chroma","luma","echo"].includes(mode);
  if(mode==="morph") {
    const maskA=outgoing.clip.masks?.find((mask)=>mask.enabled), maskB=incoming.clip.masks?.find((mask)=>mask.enabled);
    source.contours=[contour(maskA,outgoing.clip.length,w,h),contour(maskB,0,w,h)];
    source.anchor=maskA?[.5+maskA.x/100,.5+maskA.y/100]:source.anchor;
    source.target=maskB?[.5+maskB.x/100,.5+maskB.y/100]:source.target;
  }
  async function renderAt(time:number) {
    const p=(time-start)/(studio ? Math.max(1, Math.round(cut!.duration * fps) - 1) / fps : cut!.duration);
    const [aAge,bAge]=sourceClocks(mode!,cut!,time,p,outgoing!,incoming,fps);
    if(!last && ["ghost","blast","impact"].includes(mode!)) {
      await readerA.paint(outgoing!.clip,Math.max(0,outgoing!.clip.length-1/fps));
      drawClip(first,readerA,outgoing!,Math.max(0,outgoing!.clip.length-1/fps));
      last=first.getImageData(0,0,w,h);
    }
    if(warm) {
      const count=mode==="echo"?3:6;
      const delay=mode==="echo"?[2,5,9]:[1,2,3,4,5,6];
      const trail:ImageData[]=[];
      for(let index=count-1;index>=0;index--) {
        const age=Math.max(0,aAge-delay[index]/fps);
        await readerA.paint(outgoing!.clip,age);
        drawClip(first,readerA,outgoing!,age);
        trail.push(first.getImageData(0,0,w,h));
      }
      source.trail=trail;
    }
    const soundtrack=outgoing!.clip.effects.some(effectStyleUsesAudio)||incoming.clip.effects.some(effectStyleUsesAudio)
      ? audioAt(project,layers,time):undefined;
    const reads=[
      readerA.paint(outgoing!.clip,studio ? time-outgoing!.clip.start : aAge,false,soundtrack,project.reduceClipMotion,undefined,studio),
      readerB.paint(incoming.clip,studio ? time-incoming.clip.start : bAge,false,soundtrack,project.reduceClipMotion,undefined,studio),
    ];
    if(matteReader) reads.push(matteReader.paint({...incoming.clip,source:0,rate:1,fit:"cover",chromaKey:undefined,effects:[]},Math.max(0,time-start)));
    await Promise.all(reads);
    drawClip(first,readerA,outgoing!,aAge,studio);drawClip(second,readerB,incoming,bAge,studio);
    if(matteReader) source.depth=matteReader.picture.getContext("2d")!.getImageData(0,0,w,h);
    if(mode==="object" || mode==="target") source.anchor=sampleAnchor(cut!,aAge);
    source.last=last;
    if (["snare","spectrum","waveform","rhythm","soundwave","pulse","impact"].includes(mode!)) {
      source.audio=audioAt(project,layers,time);
      source.beat=musicPhase(project,layers,time);
    }
    paint(out,mode!,p,first.canvas as HTMLCanvasElement,second.canvas as HTMLCanvasElement,source,time,fps);
  }
  return {picture:out.canvas as HTMLCanvasElement,paint:renderAt,dispose(){
    readerA.dispose();readerB.dispose();matteReader?.dispose();
  }};
}
