import { presetCurveValue, type PresetKey } from "./preset-curve";
import definitions from "./clip-motion-styles.json";
import type { Mask } from "./mask";

export type MotionPhase = "enter" | "exit" | "loop" | "camera" | "hit";
type MotionOption = { key:string; label:string; default:number|string; min?:number; max?:number; step?:number; choices?:string[]; color?:boolean };
type MotionProfile = { name:string; duration:number; phase:MotionPhase; ease:string; options:MotionOption[]; depth?:boolean };
export type ClipMotion = { id:string; asset?:string; strength?:number; strengthKeys?:PresetKey[]; duration?:number; speed?:number; delay?:number; ease?:string; seed?:number; options?:Record<string,number|string> };
type Surface = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Picture = HTMLCanvasElement | OffscreenCanvas | HTMLImageElement;
const profiles: Record<string,MotionProfile> = {
  ...definitions as Record<string,MotionProfile>,
  a901: { name: "Fade in", duration: 0.6, phase: "enter", ease: "Linear", options: [] },
  a902: { name: "Fade out", duration: 0.6, phase: "exit", ease: "Linear", options: [] },
  a903: { name: "Zoom reveal", duration: 0.6, phase: "enter", ease: "Linear", options: [] },
  a904: { name: "Zoom exit", duration: 0.6, phase: "exit", ease: "Linear", options: [] },
};

export const clipMotionProfile = (id?:string) => id ? profiles[id] : undefined;
const pi=Math.PI, tau=2*pi;
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const fract=(x:number)=>x-Math.floor(x);
const radians=(x:number)=>x*pi/180;
const smooth=(x:number)=>x*x*(3-2*x);
const random=(x:number)=>fract(Math.sin(x*127.1+311.7)*43758.5453123);
const mix=(a:number,b:number,p:number)=>a+(b-a)*p;
const noise=(v:number,s:number)=>mix(random(Math.floor(v)+s),random(Math.floor(v)+1+s),smooth(fract(v)))*2-1;
const bounce=(p:number)=>1-Math.abs(Math.cos(p*3.5*pi))*(1-p)**2;
const eased=(p:number,ease:string)=>ease==="Linear"?p:ease==="In"?p*p:ease==="Smooth"?smooth(p):ease==="Bounce"?bounce(p):1-(1-p)**3;
const number=(value:number|undefined,fallback:number,lo:number,hi:number)=>Number.isFinite(value) ? Math.max(lo,Math.min(hi,value!)) : fallback;

function configuration(settings:ClipMotion,time:number,length:number,fps:number) {
  const profile=clipMotionProfile(settings.id);
  if(!profile) return;
  const id=Number(settings.id.slice(1));
  const strength=number(settings.strength,100,0,175)/100*presetCurveValue(settings.strengthKeys,time,length);
  const speed=number(settings.speed,1,.15,5);
  const delay=number(settings.delay,0,0,length);
  const authoredDuration=number(settings.duration,profile.duration,1/fps,Math.max(length,1/fps));
  const duration=Math.max(1/fps,[39,41].includes(id)?length/speed:Math.min(length,authoredDuration/speed));
  const leaving=profile.phase==="exit" && !(id===65 && settings.options?.dir==="Entrance");
  const origin=leaving ? Math.max(0,length-duration-delay) : delay;
  const local=Math.max(0,time-origin);
  const looping=profile.phase==="loop";
  const raw=looping ? fract(local/duration) : clamp(local/duration);
  const p=eased(raw,settings.ease && settings.ease!=="Default" ? settings.ease : profile.ease);
  const option=(key:string)=>{
    const spec=profile.options.find(option=>option.key===key);
    const value=settings.options?.[key];
    if(!spec) return 0;
    if(typeof spec.default==="number") return number(typeof value==="number"?value:undefined,spec.default,spec.min!,spec.max!);
    if(typeof value==="string" && (spec.choices?.includes(value)||spec.color && /^#[0-9a-f]{6}$/i.test(value))) return value;
    return spec.default;
  };
  return {id,profile,leaving,raw,p,local,origin,strength,speed,option,seed:number(settings.seed,1,0,99999),time,length,fps};
}

export function motionSourceTime(stack:ClipMotion[]|undefined,time:number,length:number,fps:number) {
  for(const settings of stack ?? []) {
    if(settings.id!=="a063" && settings.id!=="a068") continue;
    const c=configuration(settings,time,length,fps);
    if(!c || c.strength===0 || time<c.origin || c.id===68 && c.raw>=1) continue;
    const frame=Math.floor(c.local*fps+.001);
    const hold=c.id===63?2:Number(c.option("count"));
    const period=hold+(c.id===63 ? 0:2);
    return c.origin+Math.floor(frame/period)*period/fps;
  }
  return time;
}

function surface() {
  const canvas=document.createElement("canvas");
  return canvas.getContext("2d",{willReadFrequently:true})!;
}

export function createClipMotionPainter() {
  const plate=surface(), mask=surface();
  return (ctx:Surface,stack:ClipMotion[],time:number,length:number,fps:number,masks?:Mask[],maps?:Map<string,ImageData>,reduced=false)=>{
    const {width:w,height:h}=ctx.canvas;
    for(const settings of stack) {
      const c=configuration(settings,time,length,fps);
      if(!c || !c.strength) continue;
      if(c.profile.phase==="hit" && (time<c.origin || c.raw>=1)) continue;
      const {id,p,raw,local,seed,strength:k,speed}=c;
      if(reduced) {
        if(c.profile.phase==="enter" || c.profile.phase==="exit") {
          const opacity=c.leaving?1-p:p;
          ctx.save();ctx.globalCompositeOperation="destination-in";
          ctx.globalAlpha=clamp(1-k*(1-opacity));ctx.fillRect(0,0,w,h);ctx.restore();
        }
        continue;
      }
      const n=(key:string)=>Number(c.option(key)), s=(key:string)=>String(c.option(key));
      const wave=Math.sin(tau*raw), px=h/1080, rest=1-p;
      const [dx,dy]=s("dir")==="Left"?[-1,0]:s("dir")==="Top"?[0,-1]:s("dir")==="Bottom"?[0,1]:[1,0];
      const direction=s("dir")==="Counterclockwise"?-1:1;
      let x=0,y=0,sx=1,sy=1,angle=0,alpha=1,blur=0,brightness=1,ax=w/2,ay=h/2;
      let tint:string|undefined, flash=0, special="";
      const scale=(z:number)=>{sx=z;sy=z;};
      const move=(value:number)=>{x=dx*w*value;y=dy*h*value;};
      switch(id) {
        case 1: scale(raw<.42?mix(0,1+n("over")/100,eased(raw/.42,"Out")):1+n("over")/100*eased(1-(raw-.42)/.58,"In"));break;
        case 2: move(n("dist")/100*rest);blur=18*px*rest;break;
        case 3: y=px*n("dist")*rest;alpha=p;break;
        case 4: scale(1+(n("size")/100-1)*rest);alpha=p;break;
        case 5: angle=-360*n("turns")*direction*rest;scale(p);break;
        case 6: y=-h*n("dist")/100*(1-bounce(raw));scale(1);sx+=.17*n("bounce")/100*Math.abs(Math.sin(raw*pi*6))*rest;sy-=.15*n("bounce")/100*Math.abs(Math.sin(raw*pi*6))*rest;break;
        case 7: sx=1+(n("size")/100-1)*Math.cos(raw*3.8*pi)*(1-raw)**2.3;sy=1-.30*Math.cos(raw*3.8*pi)*(1-raw)**2.3;alpha=clamp(raw*8);break;
        case 8: ax=w*(.5+dx*.5);ay=h*(.5+dy*.5);angle=60*Math.cos(raw*pi*4)*(1-raw)**2.7;alpha=clamp(raw*6);break;
        case 9: blur=n("blur")*px*rest;scale(1+.10*rest);alpha=.56+.44*p;break;
        case 10: move(1.3*rest);x-=dx*3*px*Math.sin(pi*raw);y-=dy*3*px*Math.sin(pi*raw);blur=n("blur")*px*rest;break;
        case 11: ax=w*(.5+dx*.5);ay=h*(.5+dy*.5);sx=dx?p:1;sy=dx?1:p;break;
        case 12: alpha=raw<.82?1-(Math.floor(raw/.82*n("count")*2)%2):1;break;
        case 13: y=-n("dist")*px*p;alpha=rest;break;
        case 14: scale(raw<.24?1+n("over")/100*eased(raw/.24,"Out"):(1+n("over")/100)*(1-eased((raw-.24)/.76,"In")));break;
        case 15: move(1.12*p);blur=18*px*p;break;
        case 16: scale(1+(n("size")/100-1)*p);alpha=rest;break;
        case 17: scale(rest);angle=270*direction*p;break;
        case 18: y=h*1.32*raw**2*n("gravity")/100;angle=n("angle")*p;break;
        case 19: ax=w*n("x")/100;ay=h*n("y")/100;sx=rest**1.14;sy=rest**2.7;alpha=clamp(rest*5);break;
        case 20: blur=n("blur")*px*p;alpha=rest;break;
        case 21: y=n("dist")*px*wave;break;
        case 22: scale(1+n("size")/100*(.5-.5*Math.cos(tau*raw)));break;
        case 23: x=4*px*noise(local*n("rate")*speed,seed);y=4*px*noise(local*n("rate")*speed,seed+19);angle=3*noise(local*n("rate")*speed,seed+39);break;
        case 24: ay=0;angle=n("angle")*wave;break;
        case 25: angle=360*direction*local*speed/n("period");break;
        case 26: {const breath=.5-.5*Math.cos(tau*raw);scale(1+.03*breath);brightness=1+n("light")/100*breath;break;}
        case 27: x=n("dist")*px*Math.cos(tau*raw);y=n("dist")*px*wave;break;
        case 28: scale(1+n("size")/100*(Math.exp(-((raw-.19)**2)*170)+.73*Math.exp(-((raw-.37)**2)*220)));break;
        case 29: {const at=local*speed%(n("rest")+.5);x=at<.5?5*px*Math.sin(at*20*tau)*(1-2*at):0;break;}
        case 30: angle=n("angle")*wave;scale(1+.04*Math.abs(wave));break;
        case 31: scale(1+(n("size")/100-1)*(raw<.32?raw/.32:(1-(raw-.32)/.68)**3));break;
        case 32: x=n("dist")*px*noise(raw*23,seed)*(1-raw)**2;y=x*.52;angle=2*Math.sin(raw*24)*(1-raw);
          blur=n("blur")*px*Math.min(1,Math.abs(noise(raw*23+.9,seed)-noise(raw*23,seed))*2)*(1-raw);break;
        case 33: flash=.72*(1-raw)**2;tint=s("tint");scale(1+.05*(1-raw)**2);break;
        case 34: sx=1+n("size")/100*Math.sin(raw*3.4*pi)*(1-raw);sy=1-(sx-1)*.92;break;
        case 35: sx=1+n("size")/100*Math.sin(raw*6*pi)*(1-raw)**2;sy=1+n("size")/100*Math.sin(raw*6*pi+pi*.5)*(1-raw)**2;break;
        case 36: alpha=1-(Math.floor(raw*2*n("count"))%2);break;
        case 37: angle=n("angle")*Math.sin(raw*7*pi)*(1-raw);scale(1+.10*Math.sin(pi*raw));break;
        case 38: sx=1+(n("size")/100-1)*Math.cos(raw*5*pi)*(1-raw)**2;sy=1-.45*(sx-1);break;
        case 39: scale(mix(1,n("size")/100,p));break;
        case 40: scale(mix(n("size")/100,1,p));break;
        case 41: move(.05*p);scale(1+.18*p);break;
        case 42: move(1.04*rest);blur=n("blur")*px*Math.sin(pi*raw);break;
        case 43: scale(mix(1,n("size")/100,p));blur=23*px*Math.sin(pi*raw);break;
        case 44: scale(1+.30*p*n("size")/100);special="dolly";break;
        case 45: x=6*px*n("size")/100*noise(local*3*speed,seed);y=6*px*n("size")/100*noise(local*2.3*speed,seed+19);angle=.6*n("size")/100*noise(local*4*speed,seed+48);
          blur=n("blur")*px*Math.min(1,Math.abs(noise(local*3*speed+.16,seed)-noise(local*3*speed,seed))*3);break;
        case 46: scale(mix(n("size")/100,1,p));x=8*px*rest*Math.sin(24*raw);break;
        case 47: case 48: special="card";break;
        case 49: special="card";scale(.12+.88*p);angle=n("angle")*rest;break;
        case 50: case 54: case 55: case 56: special="surface";break;
        case 51: special="card";sy=1-.10*rest;break;
        case 52: special="card";ax=dx<0?0:w;break;
        case 53: scale(.10+1.9*p);move(.68*p);blur=20*px*rest;alpha=clamp(raw*9)*clamp(rest*7);break;
        case 57: special="card";tint="#e7faff";flash=.28*n("light")/100*(.5+.5*wave);break;
        case 58: special="card";angle=n("rz")*local*speed;sy=.32+.68*Math.abs(Math.cos(radians(n("rx")*local*speed)));break;
        case 59: case 60: case 62: case 64: case 66: case 67: special="glitch";break;
        case 61: special="smear";break;
        case 63: x=n("dist")*px*(Math.floor(local*fps)%2?1:-1)*(.5+.5*Math.abs(wave));break;
        case 65: special="blocks";break;
        case 68: break;
        case 69: case 70: case 71: case 72: case 73: case 74: case 75: special="reveal";break;
        case 76: special="split";break;
        case 101: {
          const swing=Math.sin(tau*raw);
          angle=n("angle")*swing;
          scale(n("scale")/100);
          break;
        }
        case 102: {
          if(s("dir")==="Horizontal") sx=Math.max(.02,p);
          else sy=Math.max(.02,p);
          alpha=clamp(p*2.6);
          blur=n("soft")/100*12*px*rest;
          break;
        }
        case 103: {
          const bounces=Math.max(2,Math.round(n("count")));
          const phase=raw*bounces;
          const idx=Math.min(bounces-1,Math.floor(phase));
          const u=phase-idx;
          const amp=(.48**idx)*(n("dist")/100);
          const height=idx===0 ? (1-u*u)*amp : 4*u*(1-u)*amp;
          y=-h*height;
          const impact=Math.exp(-(((u-.02)*18)**2))*(.18*(.6**idx));
          sx=1+impact; sy=1-impact*.85;
          alpha=clamp(raw*10);
          break;
        }
        case 104: {
          const flow=1-(1-raw)**4;
          scale(mix(n("size")/100,1,flow));
          break;
        }
        case 105: {
          const flow=raw**3.5;
          scale(mix(1,n("size")/100,flow));
          break;
        }
        case 901: alpha=p;break;
        case 902: alpha=rest;break;
        case 903: scale(1+.2*rest);break;
        case 904: scale(1+.2*p);break;
      }
      if(plate.canvas.width!==w || plate.canvas.height!==h) {
        plate.canvas.width=mask.canvas.width=w;plate.canvas.height=mask.canvas.height=h;
      }
      plate.clearRect(0,0,w,h);plate.drawImage(ctx.canvas,0,0);
      ctx.clearRect(0,0,w,h);ctx.save();
      ctx.translate(ax+x*k,ay+y*k);ctx.rotate(radians(angle*k));
      ctx.scale(Math.max(.0001,1+(sx-1)*k),Math.max(.0001,1+(sy-1)*k));ctx.translate(-ax,-ay);
      ctx.globalAlpha=clamp(1+(alpha-1)*k);
      if(blur || brightness!==1) ctx.filter="blur("+Math.max(0,blur*k)+"px) brightness("+(1+(brightness-1)*k)+")";
      const picture=plate.canvas;
      if(special==="card") {
        const turn=id===47?90*rest:id===48?90*p:id===49?180*rest:id===51?n("angle")*rest:id===52?90*rest:id===57?12*wave:n("ry")*local*speed;
        card(ctx,picture,w,h,radians(turn*k),id===47?n("perspective")/100:.52,s("axis")==="Horizontal",id===52?ax/w:.5);
      } else if(special==="surface") {
        if(id===50) {
          const count=n("count");
          const faces=Array.from({length:count},(_,i)=>raw*tau+i*tau/count).sort((a,b)=>Math.cos(a)-Math.cos(b));
          for(const t of faces) {
            ctx.save();
            const z=.56+.25*Math.cos(t);
            ctx.translate(w*(.5+.01*n("dist")*Math.sin(t)*k),h*.5);
            ctx.scale(z,z);ctx.translate(-w/2,-h/2);
            ctx.globalAlpha=.50+.48*(.5+.5*Math.cos(t));
            card(ctx,picture,w,h,t*.25,.44,false,.5);ctx.restore();
          }
        } else if(id===54) {
          depthShift(ctx,plate,maps?.get(settings.id),wave*k*n("dist")/100);
        } else if(id===55) {
          const phase=raw*4;
          const u=smooth(clamp((fract(phase)-n("rest")/.75)/(1-n("rest")/.75)));
          card(ctx,picture,w,h,pi*.5*u*k,.65,false,0);
          card(ctx,picture,w,h,-pi*.5*(1-u)*k,.65,false,1);
        } else {
          const flip=s("dir")==="Left" || s("dir")==="Top";
          ctx.save();
          if(flip){ctx.translate(w,0);ctx.scale(-1,1);}
          for(let i=0;i<48;i++) {
            const u=i/48, bend=clamp((u-(1-p)*.85)/.42);
            const shift=k*(p**2*w*.98+bend**2*w*.31);
            const span=h*(1-.37*bend*k);
            ctx.filter="brightness("+(1-.47*bend)+")";
            ctx.drawImage(picture,u*w,0,w/48+1,h,u*w-shift,bend*p*h*.16,w/48+2,span);
          }
          ctx.restore();
        }
      } else if(special==="dolly") {
        const map=maps?.get(settings.id);
        if (map) {
          depthShift(mask,plate,map,.23*p*k,true);
          ctx.drawImage(mask.canvas,0,0,w,h);
        } else for(let i=0;i<24;i++) {
          const u=(i+.5)/24,squeeze=(u-.5)**3*.88*p*k;
          ctx.drawImage(picture,clamp(u-.5/24+squeeze)*w,0,w/24,h,i*w/24,0,w/24+1,h);
        }
      } else if(special==="glitch") {
        const clock=Math.floor(local*fps/2), intensity=(id===59 || id===62 ? 1-raw : id===60 || id===66 ? raw:Math.sin(pi*raw))*k;
        if(id===67) {
          ctx.drawImage(picture,0,0);
          channels(ctx,picture,w,h,n("dist")*px*intensity,5*px*intensity);
        } else {
          const count=id===59||id===62?n("count"):id===64?34:10;
          const shift=(id===62?n("dist"):id===64?26:id===60?28*n("noise")/100:42)*px;
          for(let i=0;i<count;i++){
            const row=h/count, r=random(seed+i*17+clock*31);
            const band=id===64?Math.max(0,1-Math.abs(i/count-raw)/(n("dist")/100)):r;
            const dy2=id===66?fract(raw*n("count"))*h:0;
            const roll=id===66 && raw<.86 ? (i*row+dy2)%h:i*row;
            ctx.drawImage(picture,0,i*row,w,row,(r-.5)*shift*band*2*intensity,roll,w*(1+.065*band*intensity),row+1);
          }
          if(id!==64) channels(ctx,picture,w,h,shift*.36*intensity,0);
          if(id===66 || id===60){ctx.globalAlpha=clamp(raw**5*k);ctx.fillStyle="#0b0b11";ctx.fillRect(0,0,w,h);}
        }
      } else if(special==="smear") {
        const amount=n("dist")*px*k*Math.sin(pi*raw);
        ctx.drawImage(picture,0,0);
        for(let i=1;i<7;i++) {ctx.globalAlpha=.18/i;ctx.drawImage(picture,i*amount*.38,i*amount*.12);}
      } else if(special==="blocks") {
        ctx.drawImage(picture,0,0);
        const step=Math.max(3,n("size")*px);
        const reveal=s("dir")==="Entrance"?p:1-p;
        ctx.clearRect(0,0,w,h);
        for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step) {
          if(random(seed+x*13+y*61)<=mix(1,reveal,clamp(k))) ctx.drawImage(picture,x,y,step,step,x,y,step,step);
        }
      } else if(special==="reveal") {
        ctx.drawImage(picture,0,0);
        const amount=mix(1,p,clamp(k));
        if(amount<1) {
          reveal(mask,id,amount,n,s,seed,w,h,masks);
          ctx.globalCompositeOperation="destination-in";ctx.drawImage(mask.canvas,0,0);
        }
      } else if(special==="split") {
        const vertical=s("dir")==="Vertical";
        if(vertical){
          ctx.drawImage(picture,0,0,w,h/2,0,-p*k*h/2,w,h/2);
          ctx.drawImage(picture,0,h/2,w,h/2,0,h*(.5+.5*p*k),w,h/2);
        } else {
          ctx.drawImage(picture,0,0,w/2,h,-p*k*w/2,0,w/2,h);
          ctx.drawImage(picture,w/2,0,w/2,h,w*(.5+.5*p*k),0,w/2,h);
        }
      } else ctx.drawImage(picture,0,0);
      if(tint && flash) {
        ctx.globalCompositeOperation="source-atop";ctx.filter="none";ctx.globalAlpha=clamp(flash*k);
        if(id===57) {
          const shine=ctx.createLinearGradient(w*(raw-.28),0,w*(raw+.28),h*.65);
          shine.addColorStop(0,"transparent");shine.addColorStop(.5,tint);shine.addColorStop(1,"transparent");
          ctx.fillStyle=shine;
        } else ctx.fillStyle=tint;
        ctx.fillRect(0,0,w,h);
      }
      ctx.restore();
    }
  };
}

function card(ctx:Surface,picture:Picture,w:number,h:number,turn:number,perspective:number,vertical:boolean,anchor:number) {
  const co=Math.max(.002,Math.abs(Math.cos(turn))), si=Math.sin(turn);
  for(let i=0;i<44;i++){
    const u=i/44,v=(i+1)/44;
    const project=(value:number)=>anchor+(value-anchor)*co/Math.max(.30,1+(value-anchor)*si*perspective);
    const x=project(u), end=project(v), z=1/(1+(u-anchor)*si*perspective);
    if(vertical) ctx.drawImage(picture,0,u*h,w,h/44+1,(1-z)*w/2,x*h,w*z,Math.max(1,(end-x)*h+1));
    else ctx.drawImage(picture,u*w,0,w/44+1,h,x*w,(1-z)*h/2,Math.max(1,(end-x)*w+1),h*z);
  }
}

function channels(ctx:Surface,picture:Picture,w:number,h:number,distance:number,vertical:number){
  if(distance<=.1) return;
  ctx.save();
  ctx.globalCompositeOperation="screen";ctx.globalAlpha=.45;
  ctx.filter="grayscale(.25) sepia(1) saturate(8) hue-rotate(-52deg)";
  ctx.drawImage(picture,distance,vertical,w,h);
  ctx.filter="grayscale(.35) sepia(1) saturate(8) hue-rotate(147deg)";
  ctx.drawImage(picture,-distance,-vertical,w,h);
  ctx.restore();
}

function reveal(mask:CanvasRenderingContext2D,id:number,p:number,n:(key:string)=>number,s:(key:string)=>string,
  seed:number,w:number,h:number,masks:Mask[]|undefined) {
  mask.clearRect(0,0,w,h);mask.fillStyle="white";
  if(p<=0) return;
  if(id===69) {
    const angle=radians(n("angle")), x=Math.cos(angle)*w*.5,y=Math.sin(angle)*h*.5;
    const soft=n("soft")/100;
    const edge=mask.createLinearGradient(w*.5-x,h*.5-y,w*.5+x,h*.5+y);
    edge.addColorStop(Math.max(0,p-soft),"white");edge.addColorStop(clamp(p+soft+.001),"transparent");
    mask.fillStyle=edge;mask.fillRect(0,0,w,h);
  } else if(id===70 || id===71) {
    const x=(id===70?n("x")/100:.5)*w,y=(id===70?n("y")/100:.5)*h;
    const r=Math.hypot(w,h);
    mask.beginPath();mask.moveTo(x,y);
    if(id===71) mask.arc(x,y,r,radians(n("angle")-90),radians(n("angle")-90)+p*tau);
    else mask.arc(x,y,r*p,0,tau);
    mask.closePath();mask.fill();
  } else if(id===72) {
    const rows=n("count"), vertical=["Top","Bottom"].includes(s("dir"));
    for(let i=0;i<rows;i++){
      const amount=clamp((p-i/rows*.35)/.65);
      if(vertical) mask.fillRect(i*w/rows,s("dir")==="Bottom"?h*(1-amount):0,w/rows+1,h*amount);
      else mask.fillRect(s("dir")==="Right"?w*(1-amount):0,i*h/rows,w*amount,h/rows+1);
    }
  } else if(id===73) {
    for(let i=0;i<16;i++) {
      const y=i*h/16,r=random(seed+i);
      mask.fillRect(0,y,w*clamp(p+(r-.47)*Math.sin(pi*p)*.33*n("size")/100),h/16+1);
    }
  } else {
    const x=(id===74?n("x")/100:.5)*w,y=(id===74?n("y")/100:.5)*h;
    const shape=s("shape"), custom=shape==="Custom mask" && masks?.find(mask=>mask.shape==="custom" && mask.enabled);
    const radius=Math.hypot(w,h)*p;
    mask.beginPath();
    if(custom && custom.points?.length) {
      for(const [u,v] of custom.points) mask.lineTo(x+u*radius,y+v*radius);
    } else {
      const count=id===74||shape==="Heart"?72:shape==="Star"?10:6;
      for(let i=0;i<=count;i++){
        const t=i/count*tau;
        if(shape==="Heart") mask.lineTo(x+radius*.68*Math.sin(t)**3,y-radius*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))/24);
        else {
          const k=id===74?.84+n("rough")/100*noise(i*.51,seed)*.33:shape==="Star" && i%2?.48:1;
          mask.lineTo(x+Math.sin(t)*radius*k,y-Math.cos(t)*radius*k);
        }
      }
    }
    mask.closePath();mask.fill();
  }
}


function depthShift(ctx:Surface,source:CanvasRenderingContext2D,depth:ImageData|undefined,shift:number,dolly=false) {
  const {width:w,height:h}=source.canvas;
  const plate=source.getImageData(0,0,w,h);
  const map=depth?.data ?? plate.data;
  const out=ctx.createImageData(w,h);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const at=(y*w+x)*4,z=(.2126*map[at]+.7152*map[at+1]+.0722*map[at+2])/255;
    const spread=dolly?(1-z)*(x/w-.5):(.25*Math.floor(z*4)-.38);
    const u=Math.min(w-1,Math.max(0,Math.round(x-w*spread*shift)));
    const index=(y*w+u)*4;
    out.data[at]=plate.data[index];out.data[at+1]=plate.data[index+1];
    out.data[at+2]=plate.data[index+2];out.data[at+3]=plate.data[index+3];
  }
  ctx.putImageData(out,0,0);
}
