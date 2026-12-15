import definitions from "./effect-styles.json";
import { maskAlphaAt } from "./mask";
import type { FrameInput } from "./frame-effects";
import type { ProgramAudio } from "./timeline-signal";

export type EffectOption = { key:string; label:string; default:number|string|boolean; min?:number; max?:number; step?:number; choices?:string[]; color?:boolean; text?:boolean };
type Style = {name:string; behavior:"static"|"animated"|"audio"; cost:string; options:EffectOption[]; history?:boolean; track?:boolean; map?:string };
type Surface=CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D;
const profiles=definitions as Record<string,Style>;
export const effectStyle=(id:string)=>profiles[id];
export const effectStyleUsesAudio=(id:string)=>effectStyle(id)?.behavior==="audio";
const pi=Math.PI,tau=2*pi;
const clip=(n:number,l:number,r:number)=>Math.min(r,Math.max(l,n));
const unit=(n:number)=>clip(n,0,1);
const fract=(n:number)=>n-Math.floor(n);
const rand=(n:number)=>fract(Math.sin(n*127.1+321.5)*43758.5453);
const mix=(a:number,b:number,p:number)=>a+(b-a)*p;
const rgb=(s:string)=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
const gray=(r:number,g:number,b:number)=>.2126*r+.7152*g+.0722*b;
function surface() {
  const canvas=document.createElement("canvas");
  return canvas.getContext("2d",{willReadFrequently:true})!;
}
const surfaces=new WeakMap<Surface,{base:CanvasRenderingContext2D;result:CanvasRenderingContext2D;aux:CanvasRenderingContext2D}>();

function configuration(id:string,input:FrameInput,time:number,audio:ProgramAudio|undefined) {
  const profile=effectStyle(id);
  const t=time*clip(input.speed ?? 1,.1,5);
  const seed=clip(input.seed ?? 1,0,99999);
  const amount=clip(input.amount ?? .82,0,1);
  const a=(key:string)=>{
    const spec=profile.options.find((opt)=>opt.key===key);
    const v=input.options?.[key];
    if(!spec) return 0;
    if(typeof spec.default==="number") return typeof v==="number" && Number.isFinite(v) ? clip(v,spec.min!,spec.max!) : spec.default;
    if(typeof spec.default==="boolean") return typeof v==="boolean"?v:spec.default;
    if(typeof v!=="string") return spec.default;
    if(spec.color) return /^#[0-9a-f]{6}$/i.test(v)?v:spec.default;
    if(spec.text) return v.slice(0,24);
    return spec.choices?.includes(v)?v:spec.default;
  };
  const fallback=1-fract(time*2);
  const valid=audio?.available;
  const beat=valid ? unit(Math.max(audio.kick,audio.transient)) : fallback**5;
  const energy=valid ? audio.energy : fallback**2;
  const bass=valid ? Math.max(...audio.bands.slice(0,3)) : fallback**4;
  return { id:Number(id.slice(2)),time,t,seed,amount,beat,bass,energy,a,n:(key:string)=>Number(a(key)),s:(key:string)=>String(a(key)) };
}

type Settings=ReturnType<typeof configuration>;
type History=(frames:number)=>ImageData|undefined;

export function paintEffectStyle(ctx:Surface,id:string,current:ImageData,input:FrameInput,map:ImageData|undefined,time:number,
  fps:number,history:History,audio:ProgramAudio|undefined) {
  const c=configuration(id,input,time,audio);
  if(!c.amount || input.mix===0) return;
  const {width:w,height:h}=current;
  let layers=surfaces.get(ctx);
  if(!layers) {layers={base:surface(),result:surface(),aux:surface()};surfaces.set(ctx,layers);}
  const {base,result,aux}=layers;
  for(const stage of [base,result,aux]) {
    if(stage.canvas.width!==w || stage.canvas.height!==h) {stage.canvas.width=w;stage.canvas.height=h;}
    stage.clearRect(0,0,w,h);
  }
  base.putImageData(current,0,0);
  const mode=c.id;
  if([3].includes(mode)) sortPixels(result,current,c);
  else if([1,2,5,6,7,8,9,11,12,38,39,40,41,42,44,45,46,55,60,63,64,65,68,69,72,73,75,76,79,99].includes(mode)) {
    result.putImageData(processPixels(result,current,c,map,history,fps),0,0);
  } else if([47,49,51,52,53,54,66].includes(mode)) {
    focus(result,base,aux,current,c,map,history,fps);
  } else if([10,13,14,15,16,17,18,19,20,21,22,23,24].includes(mode)) {
    film(result,base,c,current,aux);
  } else {
    result.drawImage(base.canvas,0,0);
    decorate(result,base,aux,c,input,time);
  }
  const rendered=result.getImageData(0,0,w,h);
  const original=current.data, pixels=rendered.data;
  const blend=input.blend ?? "over", mask=input.mask;
  const weight=unit(input.mix ?? 1)*c.amount;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const at=(y*w+x)*4;
    const amount=mask ? weight*maskAlphaAt([mask],time,x/w,y/h,w,h) : weight;
    for(let channel=0;channel<3;channel++) {
      const a=original[at+channel],b=pixels[at+channel];
      const mixed=blend==="screen"?a+(255-a)*b/255:blend==="multiply"?a*b/255:blend==="add"?Math.min(255,a+b)
        :blend==="difference"?Math.abs(a-b):b;
      pixels[at+channel]=mix(a,mixed,amount);
    }
    pixels[at+3]=mix(original[at+3],pixels[at+3],amount);
  }
  ctx.putImageData(rendered,0,0);
}

function sampleIndex(w:number,h:number,x:number,y:number) {
  return (Math.floor(clip(y,0,h-1))*w+Math.floor(clip(x,0,w-1)))*4;
}

function hslHue(r:number,g:number,b:number) {
  const hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
  if(d===0) return 0;
  return fract((hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d)/6)*360;
}

function hueRotate(r:number,g:number,b:number,c:number,s:number) {
  return [
    r*(.213+.787*c-.213*s)+g*(.715-.715*c-.715*s)+b*(.072-.072*c+.928*s),
    r*(.213-.213*c+.143*s)+g*(.715+.285*c+.140*s)+b*(.072-.072*c-.283*s),
    r*(.213-.213*c-.787*s)+g*(.715-.715*c+.715*s)+b*(.072+.928*c+.072*s),
  ];
}

function sortPixels(ctx:CanvasRenderingContext2D,current:ImageData,c:Settings) {
  const {width:w,height:h,data}=current;
  const out=ctx.createImageData(w,h);
  out.data.set(data);
  const vertical=c.s("mode")==="Vertical";
  const index=(line:number,step:number)=>4*(vertical?step*w+line:line*w+step);
  const length=vertical?h:w;
  const threshold=c.n("a")*2.55;
  const luminance=(i:number)=>gray(data[i],data[i+1],data[i+2]);
  for(let line=0;line<(vertical?w:h);line++){
    let p=0;
    while(p<length){
      const start=p;
      while(p<length && luminance(index(line,p))>threshold*(.90+.14*Math.sin(line*.05+c.t*1.5))) p++;
      if(p-start<2){p=Math.max(start+1,p);continue;}
      const group=Array.from({length:p-start},(_,i)=>index(line,start+i)).sort((a,b)=>luminance(a)-luminance(b));
      const phase=Math.round(((Math.sin(c.t*.73+line*.019)+1)/2)*(group.length-1));
      for(let i=0;i<group.length;i++) {
        const source=group[(i+phase)%group.length];
        const target=index(line,start+i);
        out.data.set(data.subarray(source,source+4),target);
      }
    }
  }
  ctx.putImageData(out,0,0);
}

function processPixels(ctx:CanvasRenderingContext2D,current:ImageData,c:Settings,map:ImageData|undefined,
  history:History,fps:number) {
  const {width:w,height:h,data}=current;
  const output=ctx.createImageData(w,h);
  const out=output.data, depth=map?.data;
  const {id,time,t,seed,beat,bass}=c;
  const px=h/1080;
  const strength=c.n("a"), other=c.n("b");
  const freeOrigin=[38,40,99].includes(id);
  const cx=freeOrigin?c.n("x")/100:.5, cy=freeOrigin?c.n("y")/100:.5;
  const phase=Math.floor(t*fps/2);
  const flicker=id===6||id===11?Math.min(t,time*3/Math.max(1,id===6?strength:other)):t;
  const clock=Math.floor(flicker*Math.max(1,id===7?other:strength));
  const burst=id===6 ? fract(flicker*strength)<.085*strength : id===11 ? fract(flicker*other)<.11*other : true;
  const angle=id===11?(rand(Math.floor(flicker*other)+seed)*2-1)*strength*(burst?1:0):id===76?strength*beat:0;
  const co=Math.cos(angle*pi/180),si=Math.sin(angle*pi/180);
  const previous=history(id===8?strength:3)?.data;
  const stamp=id===9?fract(t*other):0;
  const paletteA=id===65||id===72?rgb(c.s("color")):[0,0,0];
  const paletteB=id===65||id===72?rgb(c.s("other")):[255,255,255];
  const ink=id===63?rgb(c.s("color")):[40,213,220];
  const style=c.s("mode");
  const sized=(n:number)=>Math.max(2,n*px);
  const tiles=id===60?Math.max(2,w/strength):sized(id===7?strength:other);
  const hueKey=angle!==0;
  const distort=[38,39,40,41,42,44,45,46,79,99].includes(id);
  const index=(x:number,y:number)=>sampleIndex(w,h,x,y);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const i=(y*w+x)*4,u=x/w,v=y/h;
    const dx=u-cx,dy=v-cy,dist=Math.hypot(dx,dy);
    let at=i,rr=i,bb=i,prior=false,noise=0;
    if(id===1 || id===2 || id===9) {
      const amount=id===1?strength*px*(1-.88*beat):id===2?strength*.38*px*dist**2*2
        :stamp<.34?strength*px*(.27+.73*Math.abs(Math.sin(phase*2))):0;
      const z=depth?gray(depth[i],depth[i+1],depth[i+2])/255:gray(data[i],data[i+1],data[i+2])/255;
      const rotation=id===1?other*pi/180:Math.atan2(dy,dx);
      const shift=amount*Math.cos(rotation), lift=amount*Math.sin(rotation);
      const shiftDepth=id===9?(z-.56)*amount*3.6:0;
      if(id===9) at=index(x+shiftDepth,y+shiftDepth*.44);
      rr=index(x+shiftDepth+shift,y+lift);bb=index(x+shiftDepth-shift,y-lift);
    } else if(id===5) {
      const row=Math.floor(v*strength);
      const displacement=(rand(seed+row*31+phase*71)-.5)*2*other*px;
      at=index(x+displacement*(rand(seed+row+phase)>.45?1:0),y);rr=at;bb=at;
    } else if(id===6 || id===7) {
      const cell=Math.floor(x/tiles)*31+Math.floor(y/tiles)*71;
      const r=rand(cell+clock*19+seed);
      if(burst && r>.76) {
        prior=id===7 && r<.87;
        const sample=id===7?Math.floor(x/tiles)*tiles+(x%tiles)*.43:x;
        at=index(sample,y);rr=at;bb=at;
        noise=id===6?1:r*.47;
      }
    } else if(id===8) {
      prior=beat>.28;
    } else if(id===12) {
      const sw=Math.max(4,w*other/100/2),sh=Math.max(4,h*other/100/2);
      const cell=Math.floor(x/sw)+Math.floor(y/sh)*13;
      if(rand(cell+phase*131+seed)*16<strength) {
        at=index((Math.floor(x/sw)+1)*sw-x%sw,y);rr=at;bb=at;
      }
    } else if(distort) {
      let sx=u,sy=v;
      if(id===38||id===99){
        const p=id===38?unit(t/2):unit(t/1.1);
        const radius=dist-p*.96;
        const wave=Math.sin(radius*strength*38)*Math.exp(-Math.abs(radius)*10)*(1-p);
        sx+=dx*wave*.35;sy+=dy*wave*.50;
        if(id===99) noise=Math.max(0,wave)*.17;
      } else if(id===39) sx+=.034*Math.sin(v*100/strength*3-t*3.8);
      else if(id===40){
        const r=strength/100;
        const z=1+(style==="Pinch"?1:-1)*unit(1-dist/r)**2*.77;
        sx=cx+dx*z;sy=cy+dy*z;
      } else if(id===41){
        const turn=strength*pi/180*(1-unit(dist/.68)**1.4);
        sx=cx+dx*Math.cos(turn)-dy*Math.sin(turn);sy=cy+dx*Math.sin(turn)+dy*Math.cos(turn);
      } else if(id===42){
        sx+=.047*Math.sin(v*13+t+Math.sin(u*strength*.23+t)*2);
        sy+=.044*Math.sin(u*15-t*.78+Math.cos(v*strength*.25-t)*2);
      } else if(id===44) {
        const sector=tau/strength;
        const angle=Math.abs(fract((Math.atan2(dy,dx)+t*.21)/sector)-.5)*sector;
        sx=.5+dist*.82*Math.cos(angle);sy=.5+dist*.82*Math.sin(angle);
      } else if(id===45) {
        const z=strength/100;
        if(style==="Vertical") sy=z-Math.abs(v-z);else sx=z-Math.abs(u-z);
      } else if(id===46) {
        sx=fract(u*strength);sy=fract(v*strength);
        if(Math.floor(u*strength)%2) sx=1-sx;if(Math.floor(v*strength)%2) sy=1-sy;
      } else if(id===79) {
        const cellX=Math.floor(u*7),cellY=Math.floor(v*11+t*2);
        const randX=rand(cellX*33+cellY*77+seed);
        const hx=fract(u*7)-randX,hy=fract(v*11+t*2)-.61;
        const size=.18+strength*.004;
        const d=Math.hypot(hx,hy*.47);
        const weight=unit(1-d/size)**2;
        sx+=hx*weight*.21;sy+=hy*weight*.19;noise=weight*.33;
      }
      at=index(sx*w,sy*h);rr=at;bb=at;
    } else if(id===60) {
      const centerX=(Math.floor(x/tiles)+.5)*tiles,centerY=(Math.floor(y/tiles)+.5)*tiles;
      at=index(centerX,centerY);rr=at;bb=at;
    }
    const pixels=prior&&previous?previous:data;
    let r=pixels[rr],g=pixels[at+1],b=pixels[bb+2];
    const l=gray(r,g,b)/255;
    if(hueKey) [r,g,b]=hueRotate(r,g,b,co,si);
    if(id===6&&noise>0 || id===7&&noise>0) {
      const key=Math.floor(x/tiles)*73+Math.floor(y/tiles)*29+clock*37+seed;
      r=mix(r,255*rand(key+1),noise);g=mix(g,255*rand(key+2),noise);b=mix(b,255*rand(key+3),noise);
    }
    if(id===55 || id===63) {
      const x1=index(x-1,y),x2=index(x+1,y),y1=index(x,y-1),y2=index(x,y+1);
      const line=unit((Math.hypot(data[x1+1]-data[x2+1],data[y1+1]-data[y2+1])-8)/64);
      if(id===55) {
        const ink=1-line*strength/100;
        r=Math.round(r/255*other)*255/other*ink;g=Math.round(g/255*other)*255/other*ink;b=Math.round(b/255*other)*255/other*ink;
      } else {r=ink[0]*line;g=ink[1]*line;b=ink[2]*line;}
    }
    if(id===60) {
      r=Math.round(r/85)*85;g=Math.round(g/85)*85;b=(b>127?190:40)+(style==="Warm"?-34:style==="Arcade"?31:8);
    }
    if(id===64) {
      const z=Math.min(strength-1,Math.floor(l*strength))/(strength-1);
      if(style==="Heat"){r=mix(38,255,z);g=255*z**1.6;b=mix(90,62,z);}
      else if(style==="Earth"){r=mix(34,237,z);g=mix(49,199,z);b=mix(43,117,z);}
      else {r=mix(47,250,z);g=mix(20,233,z**1.65);b=mix(105,206,z);}
    }
    if(id===65 || id===72) {
      const shadow=1-l;
      const speck=id===65?(rand(x*67+y*37+seed)-.5)*21:0;
      const shifted=index(x+strength*px,y);
      const second=id===65?(1-gray(data[shifted],data[shifted+1],data[shifted+2])/255)*.42:l;
      r=id===65?244-shadow*(244-paletteA[0])*.65-second*(244-paletteB[0])+speck:mix(paletteA[0],paletteB[0],l);
      g=id===65?233-shadow*(233-paletteA[1])*.65-second*(233-paletteB[1])+speck:mix(paletteA[1],paletteB[1],l);
      b=id===65?213-shadow*(213-paletteA[2])*.65-second*(213-paletteB[2])+speck:mix(paletteA[2],paletteB[2],l);
    }
    if(id===68) {
      const distance=Math.abs(fract((hslHue(r,g,b)-strength)/360+.5)-.5)*360;
      const color=unit(1-(distance-other*.47)/(other*.53));
      r=mix(l*255,r,color);g=mix(l*255,g,color);b=mix(l*255,b,color);
    }
    if(id===69) {
      const level=style==="Bass"?bass:beat;
      const pulse=level>.58 && fract(t*2.5)<.22 ? unit(level*1.45):0;
      r=mix(r,255-r,pulse);g=mix(g,255-g,pulse);b=mix(b,255-b,pulse);
    }
    if(id===73) {
      const tone=unit((l-.5)*(1+strength*.014)+.45)*255+(rand(x*71+y*13+seed)-.5)*other*.65;
      r=g=b=tone;
    }
    if(id===75) {
      const z=strength/100;
      r+=l*l*65*z;g+=25*(1-l)*(1-z);b+=48*(1-l)+34*l*z;
    }
    if(id===79||id===99) {r+=(255-r)*noise;g+=(255-g)*noise;b+=(255-b)*noise;}
    const alpha=pixels[at+3];
    out[i]=r;out[i+1]=g;out[i+2]=b;out[i+3]=alpha;
  }
  return output;
}

function focus(ctx:CanvasRenderingContext2D,base:CanvasRenderingContext2D,aux:CanvasRenderingContext2D,
  current:ImageData,c:Settings,map:ImageData|undefined,history:History,fps:number) {
  const {width:w,height:h,data}=current, {id,t,beat}=c;
  const px=h/1080;
  const drawBlur=(radius:number)=>{
    aux.filter="blur("+Math.max(0,radius)+"px)";
    aux.drawImage(base.canvas,-radius,-radius,w+2*radius,h+2*radius);
    aux.filter="none";
  };
  if(id===47){
    drawBlur(c.n("a")*px*beat);ctx.drawImage(aux.canvas,0,0);return;
  }
  if(id===49||id===52){
    ctx.drawImage(base.canvas,0,0);
    const count=id===52?c.n("a"):Math.max(2,Math.round(c.n("a")/50));
    for(let i=count;i>=1;i--){
      const frame=history(i*(id===52?2:1));
      if(!frame) continue;
      aux.putImageData(frame,0,0);
      ctx.globalAlpha=(id===52?.36*(c.n("b")/100)**(i*.36):.44)/(1+.19*i);
      ctx.drawImage(aux.canvas,0,0);
    }
    ctx.globalAlpha=1;
    return;
  }
  if(id===53){
    ctx.drawImage(base.canvas,0,0);
    drawBlur(1+c.n("a")*.14*px);
    ctx.globalAlpha=.12+.25*c.n("a")/100;ctx.globalCompositeOperation="screen";
    ctx.drawImage(aux.canvas,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
    return;
  }
  if(id===66){
    const size=c.n("a")*px, rough=c.n("b"), phase=Math.floor(t*rough);
    const offset=(rand(phase*17+c.seed)-.5)*px*9;
    const matte=aux.createImageData(w,h), m=map?.data;
    for(let i=0;i<data.length;i+=4){
      const x=(i/4)%w,y=Math.floor(i/(w*4));
      const alpha=m?gray(m[i],m[i+1],m[i+2])/255*m[i+3]/255
        :data[i+3]/255*unit((.49-Math.hypot(x/w-.5,(y/h-.52)*.73))*14);
      matte.data[i]=matte.data[i+1]=matte.data[i+2]=255;matte.data[i+3]=255*alpha;
    }
    aux.putImageData(matte,0,0);
    ctx.fillStyle="#d7cdbc";ctx.fillRect(0,0,w,h);
    for(let i=0;i<Math.round(w*h/185);i++){
      ctx.fillStyle=i%2?"#e9ddce":"#b3a796";
      ctx.fillRect(w*rand(i*37+c.seed),h*rand(i*13+c.seed),1,1);
    }
    ctx.save();ctx.shadowColor="#564e45";ctx.shadowBlur=size*1.2;ctx.shadowOffsetY=size*.65;
    ctx.drawImage(aux.canvas,offset,size*.15);ctx.restore();
    for(let i=0;i<8;i++){
      const angle=i*tau/8;
      ctx.drawImage(aux.canvas,offset+size*Math.cos(angle),size*Math.sin(angle));
    }
    base.globalCompositeOperation="destination-in";base.drawImage(aux.canvas,0,0);base.globalCompositeOperation="source-over";
    ctx.drawImage(base.canvas,offset,0);return;
  }
  const depth=map?.data ?? data;
  const distance=id===54?mix(c.n("a"),c.n("b"),unit(t))/100:c.n("b")/100;
  drawBlur((id===54?22:c.n("a"))*px);
  const blur=aux.getImageData(0,0,w,h);
  const out=ctx.createImageData(w,h);
  for(let i=0;i<data.length;i+=4) {
    const z=gray(depth[i],depth[i+1],depth[i+2])/255;
    const weight=unit(Math.abs(z-distance)*3.5);
    out.data[i]=mix(data[i],blur.data[i],weight);
    out.data[i+1]=mix(data[i+1],blur.data[i+1],weight);
    out.data[i+2]=mix(data[i+2],blur.data[i+2],weight);
    out.data[i+3]=data[i+3];
  }
  ctx.putImageData(out,0,0);
}

function stamp(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,size:number) {
  ctx.save();ctx.font="600 "+Math.round(Math.max(6,size))+"px monospace";
  ctx.strokeStyle="#171513";ctx.lineWidth=Math.max(1,size*.11);ctx.fillStyle="#ffbe71";
  ctx.strokeText(text,x,y);ctx.fillText(text,x,y);ctx.restore();
}

function timecode(time:number) {
  const seconds=Math.floor(time), decimals=Math.floor(fract(time)*30);
  return "00:"+String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0")+":"+String(decimals).padStart(2,"0");
}

function vignette(ctx:CanvasRenderingContext2D,w:number,h:number,centerX:number,centerY:number,inner:number,opacity:number,edge:number) {
  const g=ctx.createRadialGradient(centerX*w,centerY*h,h*inner,centerX*w,centerY*h,Math.max(h*inner+1,Math.hypot(w,h)*edge));
  g.addColorStop(0,"transparent");g.addColorStop(1,"rgba(8,7,13,"+unit(opacity)+")");
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
}

function light(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,color:string,opacity:number) {
  const [red,green,blue]=rgb(color);
  const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));
  g.addColorStop(0,"rgba("+red+","+green+","+blue+","+unit(opacity)+")");
  g.addColorStop(1,"rgba("+red+","+green+","+blue+",0)");
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
}

function film(ctx:CanvasRenderingContext2D,base:CanvasRenderingContext2D,c:Settings,current:ImageData,aux:CanvasRenderingContext2D) {
  const {width:w,height:h}=current,{id,t,seed}=c;
  const phase=Math.floor(t*18)+seed;
  const px=h/1080;
  const draw=(filter:string,x=0,y=0,scale=1)=>{
    ctx.filter=filter;ctx.drawImage(base.canvas,x+(1-scale)*w/2,y+(1-scale)*h/2,w*scale,h*scale);ctx.filter="none";
  };
  if(id===10){
    const roll=unit((t%c.n("b")-.67*c.n("b"))/.42);
    draw("saturate(.54) contrast(1.10)",0,roll*h);
    if(roll) draw("saturate(.54) contrast(1.10)",0,(roll-1)*h);
  } else if(id===13) {
    const wear=c.n("a")/100;
    draw("blur("+(wear*2.5*px)+"px) saturate(.77) contrast(.91)");
    ctx.save();ctx.globalAlpha=.2*wear;ctx.drawImage(base.canvas,4*px,0);ctx.restore();
    const y=fract(t*.83)*h,k=c.n("b")/100;
    if(k>0) ctx.drawImage(base.canvas,0,Math.floor(y),w,Math.min(h-y,h*.09),13*px*k,y,w,Math.min(h-y,h*.09));
    if(c.a("stamp")) stamp(ctx,"PLAY   "+timecode(t),w*.055,h*.12,h*.044);
  } else if(id===14 || id===20) {
    const ww=Math.min(w,h*4/3),left=(w-ww)/2;
    ctx.fillStyle="#080812";ctx.fillRect(0,0,w,h);
    ctx.save();ctx.beginPath();ctx.rect(left,0,ww,h);ctx.clip();
    const shift=id===14?c.n("a")*.25*px*Math.sin(t*19):0;
    draw(id===14?"brightness(1.15) saturate(.83)":"brightness(1.16) contrast("+(1+c.n("a")/120)+") saturate(.95)",shift,shift*.43,1.03);
    if(c.a("stamp")) {
      stamp(ctx,id===14?"REC  "+timecode(t):"12  02  '06",left+ww*.055,h*.91,h*.046);
      if(id===14 && Math.floor(t*2)%2===0){ctx.fillStyle="#ef4e68";ctx.fillRect(left+ww*.054,h*.096,w*.016,h*.023);}
    }
    ctx.restore();
  } else if(id===15 || id===16 || id===17) {
    const shift=(rand(phase*.8)-.5)*px*(id===15?9:4);
    const flicker=id===17?1+Math.sin(t*13)*c.n("a")*.004:1+(rand(phase)-.5)*.09;
    draw((id===17?"grayscale(1) contrast(1.23)":"sepia("+(id===15?.34:.11)+") saturate(.89)")+" brightness("+flicker+")",shift,shift*.43,1.03);
    vignette(ctx,w,h,.5,.5,.28,.5,.53);
    if(id===15) light(ctx,-w*.07,h*(.52+.33*Math.sin(t*.9)),w*.43,"#ff701c",c.n("b")/100*(.3+.4*Math.sin(t*.71)**2));
    if(id===16) {
      aux.filter="blur("+(Math.max(1,h*.013))+"px) sepia(.85) brightness(1.32)";
      aux.drawImage(base.canvas,0,0);aux.filter="none";
      ctx.save();ctx.globalCompositeOperation="screen";ctx.globalAlpha=c.n("b")*.004;
      ctx.drawImage(aux.canvas,0,0);ctx.restore();
    }
    if(id===17) {
      ctx.strokeStyle="#e9e0c464";ctx.lineWidth=Math.max(1,px*.9);
      for(let i=0;i<4;i++) {
        const left=rand(phase+i*26)*w;
        ctx.beginPath();ctx.moveTo(left,0);ctx.lineTo(left+(rand(i+phase)-.5)*w*.012,h);ctx.stroke();
      }
    }
  } else if(id===18) {
    draw("none");
    const timer=(t+c.n("a")*.87)%c.n("a");
    const exposure=timer<.85?Math.sin(timer/.85*pi)**2:0;
    light(ctx,w*(timer<.54?0:1),h*.58,w*.85,"#ffb536",exposure);
    light(ctx,w*.015,h*.44,w*.48,"#fff8d4",exposure*.88);
  } else if(id===19) {
    const curvature=c.n("b")/100;
    for(let j=0;j<30;j++){
      const y=j*h/30,offset=(1-Math.sin((j+.5)*pi/30))*w*.12*curvature;
      ctx.drawImage(base.canvas,0,y,w,h/30+1,offset,y,w-2*offset,h/30+1);
    }
    ctx.fillStyle="#11182767";
    for(let y=0;y<h;y+=Math.max(2,c.n("a")*px))ctx.fillRect(0,y,w,1);
    vignette(ctx,w,h,.5,.5,.14,.68,.55);
    light(ctx,w*.5,h*.42,w*.59,"#6dd6a9",.12+Math.sin(t*8)*.035);
  } else if(id===21) {
    const progress=unit(t/c.n("a"));
    ctx.save();ctx.translate(w/2,h/2);ctx.rotate(c.n("b")*pi/180);ctx.translate(-w/2,-h/2);
    ctx.fillStyle="#f3ebd9";ctx.fillRect(w*.12,h*.034,w*.76,h*.924);
    ctx.filter="saturate("+(.08+Math.min(progress,.92))+") brightness("+(1.45-.45*progress)+") contrast("+(.62+.38*progress)+")";
    ctx.drawImage(base.canvas,w*.16,h*.09,w*.68,h*.72);ctx.restore();
  } else if(id===22 || id===23) {
    const tone=c.n("a")/100;
    draw("sepia("+tone+") brightness("+(1+tone*.10)+") contrast("+(1-tone*.29)+")");
    vignette(ctx,w,h,.5,.5,.24,id===22?.66*tone:.2*tone,.55);
    if(id===22){
      ctx.strokeStyle="#f6dfbb62";ctx.lineWidth=Math.max(1,px*4);
      ctx.beginPath();ctx.moveTo(w*.12,h);ctx.bezierCurveTo(w*.55,h*.68,w*.15,h*.25,w*.31,0);ctx.stroke();
    } else light(ctx,w*.42,h*.42,w*.59,"#ffcd9c",tone*.15);
  } else if(id===24) {
    draw("saturate(.71) brightness(1.16) contrast(.88)");
    light(ctx,w*.2,h*.24,w*.65,"#fa9fd4",.41);light(ctx,w*.9,h*.72,w*.67,"#6fa4ff",.42);
    glints(ctx,current,t,seed,8+c.n("a")*.27,h*.041,"#ffe4fb");
  }
  if([10,13,15,16,17,22,23].includes(id)){
    const frame=ctx.getImageData(0,0,w,h);
    const amount=id===10?c.n("a")*.89:id===13?c.n("a")*.37:id===15||id===16?c.n("a")*.51:15;
    for(let i=0;i<frame.data.length;i+=4){
      const value=(rand(i*19+phase*577)-.5)*amount;
      frame.data[i]+=value;frame.data[i+1]+=value;frame.data[i+2]+=value;
    }
    ctx.putImageData(frame,0,0);
  }
}


function glints(ctx:CanvasRenderingContext2D,picture:ImageData,t:number,seed:number,count:number,size:number,color:string){
  const {width:w,height:h,data}=picture;
  for(let i=0;i<count;i++){
    let x=0,y=0,l=0;
    for(let j=0;j<4;j++) {
      const u=rand(seed+i*11+j*59)*w,v=rand(seed+i*27+j*19+9)*h;
      const at=sampleIndex(w,h,u,v), light=gray(data[at],data[at+1],data[at+2]);
      if(light>l){x=u;y=v;l=light;}
    }
    if(l<136) continue;
    const ring=.14+.86*Math.abs(Math.sin((t*.83+rand(i*23))*pi))**8;
    ctx.strokeStyle=color;ctx.lineWidth=Math.max(1,size*.11);
    ctx.save();ctx.globalAlpha=ring*unit((l-109)/120);
    ctx.beginPath();ctx.moveTo(x-size,y);ctx.lineTo(x+size,y);ctx.moveTo(x,y-size);ctx.lineTo(x,y+size);ctx.stroke();
    light(ctx,x,y,size*.96,color,ring*.77);ctx.restore();
  }
}

function tracked(input:FrameInput,time:number,x:number,y:number){
  const keys=input.track ?? [];
  if(!keys.length) return [x,y] as const;
  const firstAfter=keys.findIndex(key=>key.at>time);
  const before=firstAfter<=0 ? keys[firstAfter===0?0:keys.length-1] : keys[firstAfter-1];
  const after=firstAfter<0 ? before : keys[firstAfter];
  const f=before===after ? 0 : unit((time-before.at)/(after.at-before.at));
  return [.5+mix(before.x ?? 0,after.x ?? 0,f)/100,.5+mix(before.y ?? 0,after.y ?? 0,f)/100] as const;
}

function decorate(ctx:CanvasRenderingContext2D,base:CanvasRenderingContext2D,aux:CanvasRenderingContext2D,c:Settings,
  input:FrameInput,time:number) {
  const {width:w,height:h}=ctx.canvas,{id,t,seed,beat}=c;
  const px=h/1080;
  const [x,y]=tracked(input,time,([29,33,36].includes(id)?c.n("x"):50)/100,([29,33,36].includes(id)?c.n("y"):50)/100);
  if(id===25) {
    const sweep=unit(t/1.5), lean=Math.sin(c.n("b")*pi/180);
    const x=w*(-.18+1.35*sweep),y=h*(.42+lean*(sweep-.5)),tint=c.s("color");
    ctx.save();ctx.globalCompositeOperation="screen";
    light(ctx,x,y,w*.35,tint,.8);
    light(ctx,x,y,w*.10,"#fff4df",.91);
    for(let i=1;i<6;i++) light(ctx,w/2+(w/2-x)*i*.31,h/2+(h/2-y)*i*.31,w*(.011+i*.008),
      i%2?"#a3ddeb":"#746fa9",.32/i);
    ctx.restore();
  } else if(id===28) {
    const blur=c.n("a")*px;
    aux.filter="blur("+blur+"px)";
    aux.drawImage(base.canvas,-blur,-blur,w+blur*2,h+blur*2);aux.filter="none";
    ctx.save();ctx.globalAlpha=.44;ctx.globalCompositeOperation="screen";ctx.drawImage(aux.canvas,0,0);ctx.restore();
  } else if(id===29) {
    const source=base.getImageData(0,0,w,h);
    for(let i=0;i<source.data.length;i+=4){
      const level=gray(source.data[i],source.data[i+1],source.data[i+2]);
      source.data[i+3]*=unit((level-135)/120);
      source.data[i+1]*=.92;source.data[i+2]*=.71;
    }
    aux.putImageData(source,0,0);
    ctx.save();ctx.globalCompositeOperation="screen";
    const length=c.n("a")/100;
    for(let i=1;i<=9;i++) {
      const zoom=1+i*.11*length*(.94+.06*Math.cos(t*4+i));
      ctx.globalAlpha=.25/i**.28;
      ctx.drawImage(aux.canvas,x*w*(1-zoom),y*h*(1-zoom),w*zoom,h*zoom);
    }
    ctx.restore();
  } else if(id===31) {
    const offset=c.n("a")*px*(1+.28*Math.sin(t*2.3));
    ctx.save();ctx.globalCompositeOperation="screen";ctx.globalAlpha=.30;
    for(let i=0;i<3;i++){
      ctx.filter="hue-rotate("+(i*83-55)+"deg) saturate(2)";
      const dx=offset*(i-1), dy=dx*.83;
      ctx.beginPath();ctx.moveTo(i%2?w:0,0);ctx.lineTo(w*.5,h*.45);ctx.lineTo(i%2?w:0,h);ctx.closePath();
      ctx.save();ctx.clip();ctx.drawImage(base.canvas,dx,dy,w,h);ctx.restore();
    }
    ctx.restore();
  } else if(id===33) {
    ctx.save();ctx.globalCompositeOperation="screen";
    light(ctx,x*w,y*h,w*.61,"#f8d4a7",c.n("a")/100*(.53+.16*Math.sin(t*3)));
    light(ctx,x*w,y*h,w*.24,"#fffbe9",.82);ctx.restore();
  } else if(id===34) {
    const angle=c.n("a")*pi/180, period=c.n("b");
    const age=period>0?fract(t/period):unit(t/1.05);
    const x=w*(-.52+age*2.04),d=w*.31,dy=Math.sin(angle)*d,dx=Math.cos(angle)*d;
    const beam=ctx.createLinearGradient(x-dx,h/2-dy,x+dx,h/2+dy);
    beam.addColorStop(0,"transparent");beam.addColorStop(.49,"#ffffffe5");beam.addColorStop(1,"transparent");
    ctx.save();ctx.globalAlpha=Math.sin(age*pi)*.65;ctx.globalCompositeOperation="screen";
    ctx.fillStyle=beam;ctx.fillRect(0,0,w,h);ctx.restore();
  } else if(id===35) {
    const gate=fract(time*c.n("a"))<.17 ? 1:0;
    ctx.save();ctx.fillStyle=c.s("color");ctx.globalAlpha=gate*unit(beat*1.6)*.78;ctx.fillRect(0,0,w,h);ctx.restore();
  } else if(id===36) {
    const px=input.track?.length?x:x+.15*Math.sin(t*.78);
    const py=input.track?.length?y:y+.12*Math.sin(t*.57);
    vignette(ctx,w,h,px,py,c.n("a")/100*.5,.94,.35+.65*c.n("b")/100);
  } else if(id===80 || id===85) {
    const count=c.n("a"), once=id===80, p=unit(t/2.2);
    const tint=c.s("color");
    for(let i=0;i<count;i++){
      const r=rand(i*3+seed), v=rand(i*11+seed);
      const age=once?p:fract(t*(.15+.13*r)+r);
      const scale=(.017+.033*v)*h;
      const bx=once?w*(.5+(r-.5)*age*2.45):w*(.08+.84*r+.043*Math.sin(age*8+v*9));
      const by=once?h*(1.01-(.50+.55*v)*Math.sin(age*pi*.88)+age*.29):h*(1.08-1.22*age);
      ctx.save();ctx.translate(bx,by);ctx.rotate(once?age*tau*(i%3?1:-1):.45*Math.sin(age*7+v*5));
      ctx.fillStyle=tint;ctx.globalAlpha=(once?1-p:Math.sin(age*pi))*(.48+.52*v);
      if(once) {
        ctx.filter="hue-rotate("+Math.round(330*r)+"deg)";ctx.fillRect(-scale*.5,-scale*.35,scale,scale*.53);
      } else {
        ctx.beginPath();
        for(let j=0;j<=40;j++){
          const angle=j*tau/40,x=Math.sin(angle)**3;
          const y=-(13*Math.cos(angle)-5*Math.cos(2*angle)-2*Math.cos(3*angle)-Math.cos(4*angle))/17;
          ctx.lineTo(x*scale,y*scale);
        }
        ctx.closePath();ctx.fill();
      }
      ctx.restore();
    }
  } else if(id===81) {
    glints(ctx,base.getImageData(0,0,w,h),t,seed,c.n("b")*.90,h*c.n("a")*.00108,"#fff6d6");
  } else if(id===87) {
    const flicker=Math.min(t,time*3*c.n("a"));
    const pass=(flicker+c.n("a")*.88)%c.n("a"),p=unit(pass/.43);
    if(pass>=.43) return;
    const x=rand(Math.floor(flicker/c.n("a"))+seed)*w*.6+.2*w;
    ctx.fillStyle="rgba(221,237,255,"+(.36*(1-p)**2)+")";ctx.fillRect(0,0,w,h);
    ctx.save();ctx.globalAlpha=(1-p)**2;
    ctx.lineWidth=Math.max(1,4*px);ctx.strokeStyle="#edf4ff";ctx.shadowColor="#c5d9ff";ctx.shadowBlur=w*.02;
    ctx.beginPath();ctx.moveTo(x,0);
    for(let i=1;i<=13;i++)ctx.lineTo(x+(rand(i*13+seed)-.42)*w*.21,i*h/13);
    ctx.stroke();ctx.restore();
  } else if(id===89 || id===95) {
    const count=id===95?c.n("a"):80,clock=Math.floor(t*12);
    for(let i=0;i<count;i++){
      const angle=rand(i*19+seed)*tau,a=Math.sin(angle),b=Math.cos(angle);
      const rate=id===89?c.n("a")/100:1;
      const distance=id===89?fract(t*rate*(.68+.8*rand(i*51))+rand(i*31+seed))**1.6
        : .59+rand(i*51+clock+seed)*.53;
      const size=id===89?.015+.22*distance*rate:.18+rand(i*73)*.21;
      const start=id===89?distance:distance-size;
      ctx.strokeStyle=id===89?"#d6e6ff":"#fff8dc";
      ctx.save();ctx.globalAlpha=id===89?.23+.67*distance:.25+.5*rand(i*54+clock);
      ctx.lineWidth=Math.max(.7,px*(1+rand(i+seed)*2));
      ctx.beginPath();ctx.moveTo(w*(.5+a*start*.90),h*(.5+b*start*.94));
      ctx.lineTo(w*(.5+a*(start+size)*.90),h*(.5+b*(start+size)*.94));ctx.stroke();ctx.restore();
    }
  } else if(id===91) {
    const height=unit(t/.5)*Math.max(0,(h-w/c.n("a"))/2);
    ctx.fillStyle="#050507";ctx.fillRect(0,0,w,height);ctx.fillRect(0,h-height,w,height);
  } else if(id===92) {
    vignette(ctx,w,h,.5,.5,.39-.23*beat,c.n("a")/100*(.50+.5*beat),.56);
  } else if(id===94) {
    ctx.fillStyle="#141013";const rail=.123*w;
    ctx.fillRect(0,0,rail,h);ctx.fillRect(w-rail,0,rail,h);
    const slots=6,phase=fract(t*c.n("a")/100);
    ctx.fillStyle="#f5e2b9";
    for(let i=0;i<slots;i++){
      const y=(i+phase)*h/slots;
      ctx.fillRect(w*.023,y,rail*.45,h*.080);ctx.fillRect(w*.92,y,rail*.45,h*.080);
      stamp(ctx,String(24+i+Math.floor(t)),w*.080,y+h*.079,h*.025);
    }
  } else if(id===100) {
    const [cx,cy]=tracked(input,time,input.x ?? .5,input.y ?? .5);
    const size=h*.15, style=c.s("mode");
    ctx.save();ctx.translate(cx*w,cy*h);ctx.lineWidth=Math.max(1,h*.004);ctx.strokeStyle="#a1f5df";
    ctx.beginPath();
    if(style==="Circle") ctx.arc(0,0,size,0,tau);
    if(style==="Brackets") for(let i=0;i<4;i++){
      ctx.rotate(pi/2);
      ctx.moveTo(-size,-size*.55);ctx.lineTo(-size,-size);ctx.lineTo(-size*.55,-size);
    }
    const arm=style==="Crosshair"?size:size*.55;
    ctx.moveTo(-arm,0);ctx.lineTo(arm,0);ctx.moveTo(0,-arm);ctx.lineTo(0,arm);
    ctx.stroke();ctx.restore();
    stamp(ctx,c.s("label")+"  "+(input.track?.length?"LOCK":"AIM"),cx*w+size*.65,cy*h-size*.90,h*.038);
    stamp(ctx,Math.round(cx*100)+" / "+Math.round(cy*100),cx*w+size*.76,cy*h+size*.94,h*.026);
  } else if(id===101) {
    // Halo Blur Bloom (yo7p_ggb6tI)
    const intensity=c.n("a")/100, spd=c.n("b")/50;
    const pulse=.55+.45*Math.sin(t*tau*spd);
    ctx.save();
    ctx.globalCompositeOperation="screen";
    ctx.globalAlpha=.52*intensity*pulse;
    ctx.filter=`blur(${Math.max(2,w*.016*intensity*pulse)}px) brightness(${1+.6*intensity})`;
    ctx.drawImage(ctx.canvas,0,0,w,h);
    ctx.filter="none";
    ctx.restore();
  } else if(id===102) {
    // Keyframed Color Shift (fKNDlT5JbTY)
    const phase=unit(t/4);
    const hue=c.n("a")*phase;
    const sat=100+c.n("b")*phase;
    const snap=document.createElement("canvas");
    snap.width=w;snap.height=h;
    snap.getContext("2d")!.drawImage(ctx.canvas,0,0);
    ctx.save();
    ctx.clearRect(0,0,w,h);
    ctx.filter=`hue-rotate(${hue.toFixed(1)}deg) saturate(${Math.max(10,sat).toFixed(0)}%)`;
    ctx.drawImage(snap,0,0);
    ctx.filter="none";
    ctx.restore();
  } else if(id===103) {
    // Manga Bad-TV & Negative (8iUsXyzROCA)
    const power=c.n("a")/100*(.45+.55*beat), negProb=c.n("b")/100;
    const snap=document.createElement("canvas");
    snap.width=w;snap.height=h;
    snap.getContext("2d")!.drawImage(ctx.canvas,0,0);
    const tick=Math.floor(t*24);
    ctx.save();
    if(rand(tick*17+3)<negProb*(.35+.5*beat)) ctx.filter="invert(1) contrast(1.2)";
    const bands=14;
    for(let i=0;i<bands;i++) {
      const bh=h/bands, dx=(rand(tick*41+i*13)-.5)*w*.14*power;
      ctx.drawImage(snap,0,i*bh,w,bh,dx,i*bh,w,bh+1);
    }
    ctx.filter="none";
    ctx.fillStyle=`rgba(255,255,255,${.14*power})`;
    for(let y=0;y<h;y+=Math.max(3,Math.round(h/85))) ctx.fillRect(0,y,w,1);
    ctx.restore();
  } else if(id===104) {
    // Smooth Dual Ripple Glow (ml-OEIOwF5k & nvL0WYaBQKQ)
    const twist=c.n("a")/100, spd=c.n("b")/40;
    const snap=document.createElement("canvas");
    snap.width=w;snap.height=h;
    snap.getContext("2d")!.drawImage(ctx.canvas,0,0);
    const strips=40, sh=h/strips;
    ctx.clearRect(0,0,w,h);
    for(let i=0;i<strips;i++) {
      const v=i/strips;
      const dx=(Math.sin(v*16+t*6*spd)*w*.018+Math.sin(v*29-t*9*spd)*w*.009)*twist;
      ctx.drawImage(snap,0,i*sh,w,sh,dx,i*sh,w,sh+1);
    }
    ctx.save();
    ctx.globalCompositeOperation="screen";
    const grad=ctx.createRadialGradient(w*.5,h*.5,w*.06,w*.5,h*.5,w*.6);
    grad.addColorStop(0,`rgba(160,245,255,${.28*twist})`);
    grad.addColorStop(1,"rgba(0,0,0,0)");
    ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    ctx.restore();
  }
}

export function styleSourceTime(id:string,clipTime:number,input:FrameInput|undefined) {
  if(id!=="fx017" || input?.amount===0 || input?.mix===0) return clipTime;
  const settings=configuration(id,input??{},clipTime,undefined);
  const rate=settings.n("b")*clip(input?.speed ?? 1,.1,5);
  return Math.floor(clipTime*rate)/rate;
}
