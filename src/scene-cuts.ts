import { createCutStylePainter } from "./cut-styles";
import { frameType, paintFrameEffects, resetMemory, type FrameInput } from "./frame-effects";
import type { CutTransition } from "./model";
import type { ProgramAudio } from "./timeline-signal";

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Picture = HTMLCanvasElement | OffscreenCanvas | HTMLImageElement;
export type CutScene = {
  depth?: ImageData;
  last?: ImageData;
  trail?: ImageData[];
  target?: [number,number];
  anchor?: [number,number];
  contours?: [number[],number[]];
  audio?: ProgramAudio;
  beat?: number;
  options?: Record<string,number|string>;
};

const unit=(n:number)=>Math.min(1,Math.max(0,n));
const ease=(p:number)=>unit(p)**2*(3-2*unit(p));
const luma=(a:Uint8ClampedArray,i:number)=>.2126*a[i]+.7152*a[i+1]+.0722*a[i+2];
const canvas=(w:number,h:number)=>{
  const result=document.createElement("canvas");
  result.width=w;result.height=h;
  return result.getContext("2d",{willReadFrequently:true})!;
};

export function sampleAnchor(cut:CutTransition,at:number):[number,number] {
  const keys=cut.scene?.track ?? [];
  const next=keys.findIndex((key)=>key.at>at);
  const a=next===0?keys[0]:next<0?keys.at(-1):keys[next-1];
  const b=next<0?a:keys[next];
  if (!a) return cut.scene?.anchor ?? [.5,.5];
  const p=a&&b&&b.at>a.at?unit((at-a.at)/(b.at-a.at)):0;
  return [.5+((a.x ?? 0)+p*((b?.x ?? 0)-(a.x ?? 0)))/100,
    .5+((a.y ?? 0)+p*((b?.y ?? 0)-(a.y ?? 0)))/100];
}

function fill(ctx:Context,image:Picture,w:number,h:number,scale=1,x=.5,y=.5,opacity=1) {
  ctx.globalAlpha=unit(opacity);
  ctx.drawImage(image,w*x*(1-scale),h*y*(1-scale),w*scale,h*scale);
  ctx.globalAlpha=1;
}

function reticle(ctx:Context,w:number,h:number,x:number,y:number,radius:number,opacity:number) {
  ctx.save();ctx.globalAlpha=unit(opacity);ctx.translate(x*w,y*h);
  ctx.strokeStyle="#a1f4c8";ctx.lineWidth=Math.max(1,h*.0045);
  ctx.beginPath();
  for(let i=0;i<4;i++) {
    ctx.rotate(Math.PI/2);
    ctx.moveTo(-radius*.57,-radius);ctx.lineTo(-radius,-radius);ctx.lineTo(-radius,-radius*.57);
    ctx.moveTo(radius*.22,0);ctx.lineTo(radius*.42,0);
  }
  ctx.moveTo(radius*.62,0);ctx.arc(0,0,radius*.62,0,Math.PI*2);
  ctx.stroke();ctx.restore();
}

export function createScenePainter(w:number,h:number) {
  const a=canvas(w,h),b=canvas(w,h),layer=canvas(w,h),processed=canvas(w,h);
  let history=resetMemory();
  const paintStyle=createCutStylePainter();
  let previousMode="";
  const load=(ctx:Context,picture:Picture)=>{ctx.clearRect(0,0,w,h);ctx.drawImage(picture,0,0,w,h);};
  return (ctx:Context,mode:string,p:number,outgoing:Picture,incoming:Picture,source:CutScene,time:number,fps:number)=>{
    ctx.clearRect(0,0,w,h);
    if(p<=0 || p>=1) {fill(ctx,p<=0?outgoing:incoming,w,h);return;}
    if (mode === "studio-dissolve") {
      fill(ctx,outgoing,w,h);
      fill(ctx,incoming,w,h,1,.5,.5,p);
      return;
    }
    if (mode === "studio-wipe") {
      fill(ctx,outgoing,w,h);
      ctx.save();
      ctx.beginPath(); ctx.rect(0,0,p*w,h); ctx.clip();
      fill(ctx,incoming,w,h);
      ctx.restore();
      return;
    }
    if (mode === "studio-push") {
      ctx.drawImage(outgoing,-p*w,0,w,h);
      ctx.drawImage(incoming,(1-p)*w,0,w,h);
      return;
    }
    if(paintStyle(ctx,mode,p,outgoing,incoming,w,h,source.options,time,fps)) return;
    const q=ease(p), intensity=Math.sin(Math.PI*p);
    const wave=source.audio;
    const [x0,y0]=source.anchor ?? [.5,.5], [x1,y1]=source.target ?? [.5,.5];
    if (previousMode!==mode) history=resetMemory();
    previousMode=mode;
    load(a,outgoing);load(b,incoming);
    if (mode==="blast" || mode==="impact") {
      if (source.last) a.putImageData(source.last,0,0);
      const kick=mode==="impact" ? wave?.kick ?? 0 : 0;
      const point=mode==="impact" ? .60-.24*kick : .54;
      const bloom=Math.exp(-(((p-point)*7)**2));
      const zoom=1+q*(mode==="impact"?1.3:.58)+.45*kick;
      fill(ctx,incoming,w,h,1.0+.12*(1-q),x1,y1);
      ctx.filter=`blur(${bloom*w*.023}px) brightness(${1+bloom*(1.01+kick)})`;
      fill(ctx,a.canvas,w,h,zoom,x0,y0,1-ease((p-point+.22)/.44));
      ctx.filter="none";
      ctx.fillStyle=`rgba(255,237,218,${bloom*(mode==="impact"?.34:.48)})`;ctx.fillRect(0,0,w,h);
      if (mode==="impact") {
        ctx.strokeStyle=`rgba(223,248,255,${intensity*(.25+.55*kick)})`;
        ctx.lineWidth=Math.max(2,h*.030);ctx.beginPath();
        ctx.arc(x0*w,y0*h,Math.max(0,p-point+.1)*w*1.15,0,Math.PI*2);ctx.stroke();
      }
      return;
    }
    if (mode==="object" || mode==="speed" || mode==="target") {
      const ramp=mode==="speed"?.74:mode==="object"?1.20:.10;
      const scale=1+ramp*intensity**(mode==="speed"?4:2);
      if(mode==="speed") ctx.filter=`blur(${intensity**5*w*.017}px)`;
      fill(ctx,outgoing,w,h,scale,x0,y0);
      if (mode==="target") {
        ctx.save();ctx.beginPath();ctx.arc(x1*w,y1*h,q*Math.hypot(w,h)*.79,0,Math.PI*2);ctx.clip();
        fill(ctx,incoming,w,h,scale,x1,y1);ctx.restore();
        reticle(ctx,w,h,x0+(x1-x0)*q,y0+(y1-y0)*q,h*(.25-.15*q),intensity);
      } else {
        fill(ctx,incoming,w,h,scale,x1,y1,ease((p-.21)/.57));
      }
      ctx.filter="none";return;
    }
    if (mode==="pyramid" || mode==="book") {
      fill(ctx,incoming,w,h);
      if(mode==="book") {
        const theta=Math.PI*q,left=w*.5-w*.5*Math.cos(theta);
        for (let x=0;x<Math.ceil(w/2);x++) {
          const u=x/(w/2);
          const xpos=u*w*.5+(1-u)*left;
          const next=(u+2/w)*w*.5+(1-u-2/w)*left;
          const height=h*(1+.1*Math.sin(theta)*Math.sin(Math.PI*u));
          ctx.drawImage(outgoing,x,0,1,h,Math.min(xpos,next), (h-height)/2,Math.max(1,Math.abs(next-xpos)+1),height);
        }
        ctx.globalAlpha=1-q;
        ctx.drawImage(outgoing,w*.5,0,w*.5,h,w*.5,0,w*.5,h);
        ctx.globalAlpha=1;
        const fold=ctx.createLinearGradient(w*.40,0,w*.62,0);
        fold.addColorStop(0,"transparent");fold.addColorStop(.48,`rgba(12,9,6,${.55*intensity})`);
        fold.addColorStop(.53,`rgba(246,218,170,${.22*intensity})`);fold.addColorStop(1,"transparent");
        ctx.fillStyle=fold;ctx.fillRect(w*.40,0,w*.22,h);
      } else {
        ctx.fillStyle="#131c25";ctx.fillRect(0,0,w,h);
        const top=h*(.09+.07*intensity), base=h*(.93-.06*intensity);
        const pivot=w*(1-q);
        for(const [picture,left,right,shade] of [[outgoing,0,pivot,1-.31*q],[incoming,pivot,w,.67+.33*q]] as const) {
          const span=right-left;
          ctx.filter=`brightness(${shade})`;
          ctx.save();ctx.beginPath();
          ctx.moveTo(left,base);ctx.lineTo(left+.48*span,top);ctx.lineTo(right,base);ctx.closePath();ctx.clip();
          drawPyramidFace(ctx,picture,w,h,left,span,top,base);
          ctx.restore();
        }
        ctx.filter="none";
      }
      return;
    }
    if (mode==="morph") {
      fill(ctx,outgoing,w,h);
      const count=40;
      const contours=source.contours;
      ctx.save();ctx.beginPath();
      for(let k=0;k<=count;k++) {
        const theta=2*Math.PI*k/count, c=Math.cos(theta),s=Math.sin(theta);
        const radiusA=contours?.[0][k%count] ?? .32/(Math.abs(c)+Math.abs(s));
        const radiusB=contours?.[1][k%count] ?? .40;
        const r=(radiusA+(radiusB-radiusA)*q)*(.02+q*3.75);
        ctx.lineTo(w*(x0+(x1-x0)*q+r*c),h*(y0+(y1-y0)*q+r*s));
      }
      ctx.closePath();ctx.clip();
      fill(ctx,incoming,w,h);
      ctx.restore();return;
    }
    if (mode==="bloom" || mode==="glow") {
      fill(ctx,outgoing,w,h);fill(ctx,incoming,w,h,1,.5,.5,q);
      const lit=processed.createImageData(w,h);
      const orig=(p<.63?a:b).getImageData(0,0,w,h);
      const threshold=mode==="bloom"?150:98;
      for(let i=0;i<orig.data.length;i+=4) {
        const strength=unit((luma(orig.data,i)-threshold)/129)*intensity;
        lit.data[i]=orig.data[i];lit.data[i+1]=orig.data[i+1];lit.data[i+2]=orig.data[i+2];
        lit.data[i+3]=strength*orig.data[i+3];
      }
      processed.putImageData(lit,0,0);
      ctx.globalCompositeOperation="screen";
      ctx.filter=`blur(${Math.max(1,w*intensity*(mode==="bloom"?.048:.025))}px)`;
      fill(ctx,processed.canvas,w,h,1.03,.5,.5,.26+.74*intensity);
      ctx.filter="none";ctx.globalCompositeOperation="source-over";
      return;
    }
    const raster:Record<string,string>={ sort:"e121", stutter:"e123", mosh:"e120", chroma:"e147", luma:"e148", ascii:"e355", wire:"e269" };
    const id=raster[mode];
    if (id && frameType(id)) {
      load(processed,p<.5?outgoing:incoming);
      if(mode==="stutter") {
        fill(ctx,p<.5?outgoing:incoming,w,h);
        return;
      }
      if(source.trail?.length && ["mosh","chroma","luma"].includes(mode)) {
        history.previous=source.trail.map((pixels,i)=>({at:time-(source.trail!.length-i)/fps,pixels}));
        history.at=time-1/fps;
      }
      const inputs:Record<string,FrameInput>={ [id]:{ amount:.75+intensity*.25 } };
      const maps=source.depth?new Map([[id,source.depth]]):new Map<string,ImageData>();
      paintFrameEffects(processed,[id],inputs,maps,time,history,fps);
      fill(ctx,outgoing,w,h);fill(ctx,incoming,w,h,1,.5,.5,q);
      fill(ctx,processed.canvas,w,h,1,.5,.5,ease(intensity));
      return;
    }
    if (mode==="echo" || mode==="ghost") {
      fill(ctx,outgoing,w,h);fill(ctx,incoming,w,h,1,.5,.5,q);
      const trails=mode==="ghost" ? (source.last?[source.last]:[]) : source.trail ?? [];
      for (let k=0;k<trails.length;k++) {
        processed.putImageData(trails[k],0,0);ctx.globalCompositeOperation=mode==="ghost"?"screen":"source-over";
        fill(ctx,processed.canvas,w,h,1+.014*(k+1),.38,.54,
          intensity*(mode==="ghost"?.59:.39/Math.sqrt(trails.length))/(1+k*.31));
      }
      ctx.globalCompositeOperation="source-over";return;
    }
    if(mode==="occluder"){
      fill(ctx,p<.5?outgoing:incoming,w,h);
      if(source.depth) {
        const pixels=source.depth;
        const matte=layer.createImageData(w,h);
        for(let i=0;i<pixels.data.length;i+=4) matte.data[i+3]=luma(pixels.data,i)*intensity**4;
        layer.putImageData(matte,0,0);fill(ctx,layer.canvas,w,h);
      } else {
        ctx.fillStyle=`rgba(0,0,0,${intensity**7})`;ctx.fillRect(0,0,w,h);
      }
      return;
    }
    const pixelsA=a.getImageData(0,0,w,h), pixelsB=b.getImageData(0,0,w,h);
    const aa=pixelsA.data,bb=pixelsB.data,depth=source.depth?.data ?? aa;
    const result=layer.createImageData(w,h), out=result.data;
    const face=mode==="layers" || mode==="parallax" || mode==="flip" || mode==="diorama";
    for (let y=0;y<h;y++) for(let x=0;x<w;x++){
      const index=4*(y*w+x), u=x/w,v=y/h;
      let i=index,j=index,mix=q,light=1;
      if (face) {
        const z=Math.min(3,Math.floor(luma(depth,index)/64));
        const shift=mode==="parallax"?(z-1.45)*.31*q:mode==="diorama"?Math.sign(u-.5)*(z+.6)*.145*q:(z-1.45)*.38*q;
        const sx=u-shift;
        const sy=v+(mode==="parallax"?(z-1.5)*(v-.5)*.22*q:0);
        i=4*(Math.max(0,Math.min(h-1,Math.round(sy*h)))*w+Math.max(0,Math.min(w-1,Math.round(sx*w))));
        const other=Math.min(3,Math.floor(luma(depth,i)/64));
        const gap=sx<0||sx>=1||other!==z?1:0;
        if (mode==="flip") {
          const rotating=Math.cos(Math.PI*(q-(z-1.5)*.071));
            const middle=(Math.floor(v*4)+.5)/4;
          const distance=v-middle;
          const faceHeight=Math.max(.018,Math.abs(rotating));
          const projectedY=unit(middle+distance/faceHeight);
          const row=Math.min(h-1,Math.round(h*projectedY));
          const column=Math.max(0,Math.min(w-1,Math.round((u-shift)*w)));
          i=4*(row*w+column);
          j=4*(row*w+x);
          mix=rotating<0||Math.abs(distance)>.125*faceHeight?1:0;
          light=.63+.37*faceHeight;
        } else {
          mix=gap?ease(p*1.7):ease((p-.12-z*.09)*1.75);
          if (mode==="diorama") light=.70+.30*Math.max(0,1-Math.abs(u-.5)*2)+.13*(z/3);
        }
      } else if (mode==="film") {
        const noise=((x*71+y*113+Math.floor(time*fps)*37)%257)/256-.5;
        const density=(luma(aa,i)-luma(bb,j))/255;
        mix=ease(p+.17*intensity*density+.105*intensity*noise);
        light=1+noise*.13*intensity;
      } else {
        const snare=wave?.snare ?? 0, energy=wave?.energy ?? 0;
        const col=Math.min(11,Math.floor(u*12));
        const band=wave?.bands[col] ?? 0;
        const sample=wave?.waveform[Math.min(23,Math.floor(u*24))] ?? 0;
        if (mode==="snare") mix=Number(u<unit(q+snare*intensity*.62+Math.sin(v*14)*snare*.09));
        if (mode==="spectrum") mix=Number(1-v < unit(q+band*intensity*.8));
        if (mode==="waveform") mix=ease((q+sample*intensity*.39-v)*18+.52);
        if (mode==="rhythm") {
          const cell=(Math.floor(u*9)*17+Math.floor(v*6)*11)%23/23;
          const phase=source.beat ?? 0;
          mix=Number(cell<unit(q+energy*intensity*.13+intensity*.12*Math.floor(phase*4)/4));
        }
        if (mode==="soundwave") {
          const dx=u-x0,dy=v-y0, radius=Math.hypot(dx,dy);
          const front=q*.90;
          const ring=Math.exp(-(((radius-front)*20)**2))*(.14+.86*energy)*intensity;
          const xx=Math.max(0,Math.min(w-1,Math.round(x-dx*ring*w*.42)));
          const yy=Math.max(0,Math.min(h-1,Math.round(y-dy*ring*h*.42)));
          i=(yy*w+xx)*4;mix=ease((front-radius)*14+.42);light=1+ring*.21;
        }
        if (mode==="pulse") mix=unit(q+intensity*.35*(energy+(wave?.kick ?? 0))*(.5+.5*Math.sin(2*Math.PI*(source.beat ?? q))));
      }
      const incomingAlpha=bb[j+3]/255*mix;
      const outgoingAlpha=aa[i+3]/255*(1-mix);
      const alpha=incomingAlpha+outgoingAlpha;
      if (alpha<=0) continue;
      for (let c=0;c<3;c++) out[index+c]=(aa[i+c]*outgoingAlpha+bb[j+c]*incomingAlpha)/alpha*light;
      out[index+3]=alpha*255;
    }
    ctx.putImageData(result,0,0);
  };
}

function drawPyramidFace(ctx:Context,picture:Picture,w:number,h:number,left:number,span:number,top:number,base:number) {
  for(let y=Math.floor(top);y<Math.ceil(base);y++){
    const p=unit((y-top)/(base-top)), width=Math.max(1,span*p);
    ctx.drawImage(picture,0,Math.min(h-1,Math.floor(h*p)),w,1,left+(span-width)*.48,y,width,1);
  }
}
