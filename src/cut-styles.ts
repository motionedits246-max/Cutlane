type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Plate = HTMLCanvasElement | OffscreenCanvas | HTMLImageElement;
type CutControl = { key:string; label:string; default:number|string; min?:number; max?:number; step?:number };
const controls:Record<string,CutControl> = {
  "flash-dip": {key:"color",label:"Flash color",default:"#ffffff"},
  "radial-through": {key:"amount",label:"Outgoing scale (%)",default:300,min:130,max:450},
  "spin-blur": {key:"angle",label:"Angle (°)",default:90,min:-240,max:240},
  "glitch-switch": {key:"amount",label:"Intensity (%)",default:75,min:0,max:100},
  "double-doors": {key:"count",label:"Doors",default:2,min:2,max:6},
  "pixelate": {key:"size",label:"Block size (px)",default:64,min:8,max:196},
  "zoom-punch": {key:"amount",label:"Outgoing scale (%)",default:160,min:110,max:300},
  "slice-slide": {key:"count",label:"Slices",default:6,min:2,max:24},
  "tri-shatter": {key:"count",label:"Shard count",default:48,min:8,max:160},
  // Creator Pack v1 (YouTube Editing Tutorials)
  "pull-in-smooth": {key:"amount",label:"Pull strength (%)",default:155,min:115,max:260},
  "ae-fast-halo": {key:"amount",label:"Halo bloom (%)",default:85,min:20,max:100},
  "popup-tilt-cutout": {key:"angle",label:"Start tilt (°)",default:-37,min:-75,max:75},
  "zoom-cutout": {key:"amount",label:"Start scale (%)",default:32,min:10,max:85},
  "seamless-cross-overlay": {key:"amount",label:"Softness (%)",default:75,min:20,max:100},
  "manga-badtv-glitch": {key:"amount",label:"Glitch intensity (%)",default:85,min:20,max:100},
  "manga-mosaic-strobe": {key:"size",label:"Mosaic block (px)",default:44,min:12,max:120},
  "magnates-fg-rise": {key:"amount",label:"Background blur (px)",default:24,min:6,max:48},
  "sliced-cutout-glow": {key:"amount",label:"Glow flash (%)",default:85,min:15,max:100},
  "dual-ripple-caustic": {key:"amount",label:"Ripple twist (%)",default:70,min:15,max:100},
  "reverse-speed-ramp": {key:"amount",label:"Ramp intensity (%)",default:80,min:20,max:100},
  "impact-shake-flash": {key:"amount",label:"Shake power (%)",default:75,min:15,max:100},
  "hblur-whip-flash": {key:"amount",label:"Blur smear (px)",default:28,min:8,max:60},
  "vortex-cutout-aura": {key:"amount",label:"Swirl glow (%)",default:80,min:20,max:100},
  "manga-radial-flash": {key:"amount",label:"Radial burst (%)",default:80,min:20,max:100},
  "dual-split-slide": {key:"amount",label:"Split feather (px)",default:8,min:0,max:40},
  "pillar-object-wipe": {key:"angle",label:"Edge angle (°)",default:12,min:-45,max:45},
  "speed-ramp-flash-blur": {key:"amount",label:"Motion blur (%)",default:70,min:20,max:100},
  "dip-black-pace": {key:"amount",label:"Black hold (%)",default:18,min:4,max:45},
};
export const cutStyleControl=(mode?:string)=>mode ? controls[mode] : undefined;
const unit=(n:number)=>Math.max(0,Math.min(1,n));
const rand=(n:number)=>{const x=Math.sin(n*23.191+89.78)*43758.5453;return x-Math.floor(x);};
const ease=(p:number)=>unit(p)**2*(3-2*unit(p));
const cubicIn=(p:number)=>unit(p)**3;
const cubicOut=(p:number)=>1-(1-unit(p))**3;
const cubicInOut=(p:number)=>{const t=unit(p);return t<.5?4*t**3:1-((-2*t+2)**3)/2;};
type Settings = Record<string,number|string>|undefined;

function draw(ctx:Context,image:Plate,w:number,h:number,scale:number,angle=0,opacity=1,tx=0,ty=0) {
  ctx.save();ctx.globalAlpha=unit(opacity);ctx.translate(w/2+tx,h/2+ty);ctx.rotate(angle);
  ctx.drawImage(image,-w*scale/2,-h*scale/2,w*scale,h*scale);ctx.restore();
}

function drawCutoutSubject(
  ctx:Context,image:Plate,w:number,h:number,
  tx:number,ty:number,scale:number,angle:number,opacity:number,glow=0,
  sliceRange?:[number,number]
) {
  ctx.save();
  ctx.globalAlpha=unit(opacity);
  ctx.translate(w/2+tx,h/2+ty);
  ctx.rotate(angle);
  ctx.scale(scale,scale);
  ctx.beginPath();
  if(sliceRange) {
    const [top,bot]=sliceRange;
    ctx.rect(-w*.36, -h*.5 + top*h, w*.72, Math.max(1,(bot-top)*h));
  } else {
    // Soft foreground subject silhouette (head + torso / center object oval)
    ctx.ellipse(0, h*.06, w*.27, h*.44, 0, 0, Math.PI*2);
  }
  ctx.clip();
  if(glow>0.01) {
    ctx.filter=`brightness(${1+glow*1.85}) contrast(${1+glow*.45})`;
  }
  ctx.drawImage(image,-w/2,-h/2,w,h);
  ctx.filter="none";
  if(glow>0.05) {
    ctx.globalCompositeOperation="screen";
    ctx.fillStyle=`rgba(255,255,255,${unit(glow*.55)})`;
    ctx.fillRect(-w/2,-h/2,w,h);
  }
  ctx.restore();
}

export function createCutStylePainter() {
  const paper=document.createElement("canvas");
  const buffer=paper.getContext("2d")!;
  return (ctx:Context,mode:string,p:number,first:Plate,second:Plate,width:number,height:number,options:Settings,time:number,fps:number)=>{
    const spec=controls[mode];
    if(!spec) return false;
    const choice=options?.[spec.key];
    const setting=typeof choice==="number" && Number.isFinite(choice) ? Math.min(spec.max!,Math.max(spec.min!,choice)) : Number(spec.default);
    const w=width,h=height,q=ease(p),wave=Math.sin(Math.PI*p);
    if(mode==="flash-dip") {
      draw(ctx,p<.34?first:second,w,h,1);
      ctx.save();ctx.fillStyle=typeof choice==="string" && /^#[0-9a-f]{6}$/i.test(choice) ? choice : "#ffffff";
      ctx.globalAlpha=p<.34?ease(p/.34):(1-(p-.34)/.66)**1.9;ctx.fillRect(0,0,w,h);ctx.restore();
    } else if(mode==="radial-through" || mode==="spin-blur" || mode==="zoom-punch") {
      const spin=mode==="spin-blur";
      const scale=spin?1+.45*q:1+(setting/100-1)*q;
      const incoming=mode==="radial-through"? .30+.70*q:mode==="zoom-punch"?1.2-.20*q:.70+.3*q;
      const angle=spin?setting*Math.PI/180:0;
      draw(ctx,first,w,h,scale,angle*q);
      const blur=wave**2;
      if(spin) ctx.filter="blur("+(blur*w*.025)+"px)";
      else for(let i=1;i<=6;i++) draw(ctx,first,w,h,scale*(1-.10*i*blur),0,blur*.105);
      draw(ctx,second,w,h,incoming,-angle*(1-q),ease((p-.30)/.56));
      ctx.filter="none";
    } else if(mode==="glitch-switch") {
      const source=p<.5?first:second,num=12,tick=Math.floor(time*fps/2);
      const strength=wave*setting/100;
      draw(ctx,source,w,h,1);
      for(let i=0;i<num;i++){
        const h1=h/num,x=(rand(tick*59+i*21)-.5)*w*.25*strength;
        ctx.drawImage(source,0,h1*i,w,h1,x,h1*i,w,h1+1);
      }
      ctx.save();ctx.globalAlpha=strength*.48;ctx.globalCompositeOperation="screen";
      ctx.filter="grayscale(1) sepia(1) saturate(12) hue-rotate(-44deg)";
      ctx.drawImage(source,w*strength*.022,0,w,h);
      ctx.filter="grayscale(1) sepia(1) saturate(8) hue-rotate(151deg)";
      ctx.drawImage(source,-w*strength*.022,0,w,h);
      ctx.filter="none";ctx.globalAlpha=strength*.24;ctx.fillStyle="#c3e8ff";
      for(let i=0;i<25;i++) ctx.fillRect(w*rand(i+tick*2),h*rand(i+tick*17),w*.033,1+h*.011*rand(i+3));
      ctx.restore();
    } else if(mode==="double-doors") {
      draw(ctx,second,w,h,1);
      const doors=Math.round(setting),span=w/doors;
      for(let door=0;door<doors;door++){
        const hinge=door%2,co=Math.max(.001,Math.cos(q*Math.PI/2)), si=Math.sin(q*Math.PI/2);
        for(let i=0;i<32;i++){
          const u=i/32,v=(i+1)/32;
          const pos=(a:number)=>hinge+(a-hinge)*co/(1+Math.abs(a-hinge)*si*.65);
          const x=pos(u),s=1/(1+Math.abs(u-hinge)*si*.62);
          ctx.filter="brightness("+(1-si*.32)+")";
          ctx.drawImage(first,door*span+u*span,0,span/32+1,h,door*span+x*span,(1-s)*h/2,Math.max(1,(pos(v)-x)*span+1),h*s);
        }
      }
      ctx.filter="none";
    } else if(mode==="pixelate") {
      const px=Math.max(1,setting*w/1920*wave);
      paper.width=Math.max(1,Math.round(w/px));paper.height=Math.max(1,Math.round(h/px));
      buffer.drawImage(p<.5?first:second,0,0,paper.width,paper.height);
      ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(paper,0,0,w,h);ctx.restore();
    } else if(mode==="slice-slide") {
      draw(ctx,second,w,h,1);
      const count=Math.round(setting),sw=w/count;
      for(let i=0;i<count;i++) {
        const delay=.24*rand(i+17);
        const shift=ease((p-delay)/(1-delay))*h*(i%2?-1:1);
        ctx.drawImage(first,i*sw,0,sw,h,i*sw,shift,sw+1,h);
      }
    } else if(mode==="tri-shatter") {
      draw(ctx,second,w,h,1);
      const columns=Math.max(2,Math.round(Math.sqrt(setting*.85))),rows=Math.max(2,Math.ceil(setting/(2*columns)));
      const sw=w/columns,sh=h/rows;
      for(let row=0;row<rows;row++) for(let column=0;column<columns;column++) for(let tri=0;tri<2;tri++) {
        const x=sw*column,y=sh*row,t=(row*columns+column)*2+tri;
        const age=ease((p-.26*rand(t))/(.74+.26*(1-rand(t))));
        if(age>=.995) continue;
        ctx.save();ctx.translate(x+(rand(t+11)-.5)*w*age*.84,y+h*age**2*(.44+rand(t+53)));
        ctx.rotate(age*(rand(t+51)-.5)*3);
        ctx.scale(1+age*.77,1+age*.77);
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(sw,sh);ctx.lineTo(tri?0:sw,tri?sh:0);ctx.closePath();ctx.clip();
        ctx.globalAlpha=unit((1-age)*3);
        ctx.drawImage(first,-x,-y,w,h);ctx.restore();
      }
    } else if(mode==="pull-in-smooth") {
      // CWSxb6k7gBw: Smooth Pull In II
      const peak=setting/100;
      const outP=cubicIn(unit(p*2));
      const inP=cubicOut(unit((p-.5)*2));
      if(p<.5) {
        const s=1+(peak-1)*outP;
        draw(ctx,first,w,h,s);
        for(let i=1;i<=4;i++) draw(ctx,first,w,h,s*(1-.045*i*outP),0,outP*.14);
      } else {
        const s=1+(peak-1)*.45*(1-inP);
        draw(ctx,second,w,h,s);
        for(let i=1;i<=4;i++) draw(ctx,second,w,h,s*(1+.035*i*(1-inP)),0,(1-inP)*.14);
      }
    } else if(mode==="ae-fast-halo") {
      // yo7p_ggb6tI: AE Fast Speed-Zoom + Halo Blur + Pendulum settle
      const bloom=setting/100;
      const swing=Math.sin(p*Math.PI*2)*0.035*(1-p);
      draw(ctx,p<.5?first:second,w,h,1);
      if(p<.5) {
        const u=cubicIn(p*2);
        draw(ctx,first,w,h,1+.85*u,swing);
      } else {
        const u=cubicOut((p-.5)*2);
        draw(ctx,second,w,h,1.65-.65*u,swing);
      }
      ctx.save();
      ctx.globalCompositeOperation="screen";
      ctx.filter=`blur(${Math.max(1,w*.018*wave*bloom)}px) brightness(${1+wave*.75*bloom})`;
      draw(ctx,p<.5?first:second,w,h,1+.12*wave,0,wave*.65*bloom);
      ctx.filter="none";
      ctx.restore();
    } else if(mode==="popup-tilt-cutout") {
      // -viQAeGmw_U: Pop-Up Tilt Cutout (-37 deg Cubic In)
      const tiltRad=(setting*Math.PI)/180;
      if(p<.72) {
        const u=cubicIn(p/.72);
        draw(ctx,first,w,h,1+.04*u);
        drawCutoutSubject(ctx,second,w,h,0,h*.55*(1-u),.55+.45*u,tiltRad*(1-u),unit(p*5),0);
      } else {
        const u=cubicOut((p-.72)/.28);
        draw(ctx,first,w,h,1.04);
        draw(ctx,second,w,h,1,0,u);
        drawCutoutSubject(ctx,second,w,h,0,0,1,0,1-u,0);
      }
    } else if(mode==="zoom-cutout") {
      // TG0gUWy0Ojg: Zoom-In Cutout (Cubic In scale lock)
      const startScale=setting/100;
      if(p<.74) {
        const u=cubicIn(p/.74);
        draw(ctx,first,w,h,1+.05*u);
        const s=startScale+(1-startScale)*u;
        drawCutoutSubject(ctx,second,w,h,0,h*.08*(1-u),s,0,unit(p*4.5),0);
      } else {
        const u=cubicOut((p-.74)/.26);
        draw(ctx,first,w,h,1.05);
        draw(ctx,second,w,h,1,0,u);
      }
    } else if(mode==="seamless-cross-overlay") {
      // CcEko55_NWw & ZL7FZE_4rDg: 1.0s Seamless Long Cross-Overlay
      const soft=setting/100;
      const blend=cubicInOut(p);
      draw(ctx,first,w,h,1+.03*soft*blend,0,1);
      draw(ctx,second,w,h,1+.03*soft*(1-blend),0,blend);
    } else if(mode==="manga-badtv-glitch") {
      // 8iUsXyzROCA Glitch 1: Bad TV + Negative + Camera Shake
      const power=setting/100;
      const tick=Math.floor(time*fps);
      const src=p<.5?first:second;
      const sx=(rand(tick*31+3)-.5)*w*.05*wave*power;
      const sy=(rand(tick*47+9)-.5)*h*.04*wave*power;
      const neg=p>.36 && p<.64 && (tick%2===0);
      ctx.save();
      if(neg) ctx.filter="invert(1) contrast(1.25)";
      draw(ctx,src,w,h,1+.06*wave*power,0,1,sx,sy);
      const bands=16;
      for(let i=0;i<bands;i++) {
        const bh=h/bands;
        const shift=(rand(tick*67+i*19)-.5)*w*.22*wave*power;
        ctx.drawImage(src,0,i*bh,w,bh,shift+sx,i*bh+sy,w,bh+1);
      }
      ctx.filter="none";
      ctx.fillStyle=`rgba(255,255,255,${wave*.18*power})`;
      for(let y=0;y<h;y+=Math.max(3,Math.round(h/90))) ctx.fillRect(0,y,w,1);
      ctx.restore();
    } else if(mode==="manga-mosaic-strobe") {
      // 8iUsXyzROCA Glitch 2: Mosaic + Vertical Blur + Edge Glow + Tremor Strobe
      const src=p<.5?first:second;
      const px=Math.max(1,setting*w/1920*wave);
      paper.width=Math.max(1,Math.round(w/px));paper.height=Math.max(1,Math.round(h/px));
      buffer.drawImage(src,0,0,paper.width,paper.height);
      ctx.save();
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(paper,0,0,w,h);
      ctx.imageSmoothingEnabled=true;
      // Vertical blur smear
      ctx.globalAlpha=wave*.42;
      for(let i=-3;i<=3;i++) draw(ctx,src,w,h,1,0,wave*.14,0,i*h*.028*wave);
      // Tremor strobe & cyan/orange edge glow
      const strobe=Math.floor(p*14)%2===0 ? .28*wave : 0;
      ctx.globalCompositeOperation="screen";
      ctx.fillStyle=`rgba(110,235,255,${strobe})`;
      ctx.fillRect(0,0,w,h);
      ctx.restore();
    } else if(mode==="magnates-fg-rise") {
      // qSmyogAJudM: MagnatesMedia Foreground Rise + Background Gaussian Blur
      const maxBlur=setting*w/1280;
      const bgBlur=maxBlur*Math.sin(Math.PI*p);
      const bgMix=cubicInOut(unit((p-.22)/.56));
      const bgScale=1+.08*(1-cubicOut(p));
      draw(ctx,first,w,h,1);
      ctx.save();
      ctx.filter=`blur(${bgBlur.toFixed(1)}px)`;
      // Crossfade over an opaque outgoing plate instead of fading both
      // plates independently and opening a hole in the composite.
      draw(ctx,first,w,h,1+.06*p);
      draw(ctx,second,w,h,bgScale,0,bgMix);
      ctx.filter="none";
      ctx.restore();
      const fgU=cubicOut(unit(p/.78));
      const fgAlpha=p<.78 ? unit(p*6) : 1-cubicOut((p-.78)/.22);
      drawCutoutSubject(ctx,second,w,h,0,h*.62*(1-fgU),1,0.14*(1-fgU),fgAlpha,0);
    } else if(mode==="sliced-cutout-glow") {
      // ml-OEIOwF5k & nvL0WYaBQKQ: 3-Slice Mirror-Mask Cutout with Overexposed Glow Flash + Shake
      const glowPower=setting/100;
      const baseAlpha=p>.82 ? cubicOut((p-.82)/.18) : 0;
      draw(ctx,first,w,h,1);
      if(baseAlpha>0) draw(ctx,second,w,h,1,0,baseAlpha);
      const slices:[number,number,number][] = [
        [0.0, 0.34, 0.0],
        [0.34, 0.67, 0.24],
        [0.67, 1.0, 0.48],
      ];
      for(let i=0;i<slices.length;i++) {
        const [top,bot,start]=slices[i];
        if(p<start) continue;
        const local=unit((p-start)/.34);
        const flash=Math.max(0,1-local*2.4)*glowPower;
        const jitter=(1-local)*w*.016*Math.sin(local*24+i*3);
        const unfold=cubicOut(local);
        const mid=(top+bot)/2;
        const half=(bot-top)/2*unfold;
        drawCutoutSubject(ctx,second,w,h,jitter,0,1,0,1-baseAlpha*.6,flash,[mid-half,mid+half]);
      }
    } else if(mode==="dual-ripple-caustic") {
      // ml-OEIOwF5k & nvL0WYaBQKQ: Smooth Dual Ripple + Screen Caustic Glow
      const twist=setting/100;
      const decay=wave;
      const src=p<.5?first:second;
      draw(ctx,src,w,h,1);
      const strips=44;
      const sh=h/strips;
      for(let i=0;i<strips;i++) {
        const v=i/strips;
        const dx=(Math.sin(v*18+p*14)*w*.022 + Math.sin(v*31-p*20)*w*.012)*decay*twist;
        ctx.drawImage(src,0,i*sh,w,sh,dx,i*sh,w,sh+1);
      }
      ctx.save();
      ctx.globalCompositeOperation="screen";
      const grad=ctx.createRadialGradient(w*.5,h*.5,w*.05,w*.5,h*.5,w*.62);
      grad.addColorStop(0,`rgba(165,245,255,${.42*decay*twist})`);
      grad.addColorStop(.5,`rgba(95,180,255,${.22*decay*twist})`);
      grad.addColorStop(1,"rgba(0,0,0,0)");
      ctx.fillStyle=grad;
      ctx.fillRect(0,0,w,h);
      ctx.restore();
    } else if(mode==="reverse-speed-ramp") {
      // ml-OEIOwF5k: Reverse Speed-Ramp Echo
      const power=setting/100;
      if(p<.5) {
        const u=cubicIn(p*2);
        draw(ctx,first,w,h,1+.38*power*u);
        for(let i=1;i<=3;i++) draw(ctx,first,w,h,1+.38*power*Math.max(0,u-i*.08),0,.18*u);
      } else {
        const u=cubicOut((p-.5)*2);
        const rev=1-u;
        draw(ctx,second,w,h,1+.38*power*rev);
        for(let i=1;i<=3;i++) draw(ctx,second,w,h,1+.38*power*(rev+i*.07),0,.18*rev);
      }
    } else if(mode==="impact-shake-flash") {
      // ml-OEIOwF5k & nvL0WYaBQKQ: Impact Decay Shake + White Flash + Flow-2 Settle
      const power=setting/100;
      if(p<.35) {
        const u=cubicIn(p/.35);
        draw(ctx,first,w,h,1+.24*power*u);
      } else {
        const u=unit((p-.35)/.65);
        const decay=(1-u)**2.2;
        const sx=Math.sin(u*38)*w*.038*decay*power;
        const sy=Math.cos(u*31)*h*.032*decay*power;
        const s=1+.22*power*decay;
        draw(ctx,second,w,h,s,Math.sin(u*22)*.03*decay*power,1,sx,sy);
        ctx.save();
        ctx.globalCompositeOperation="screen";
        ctx.fillStyle=`rgba(255,255,255,${.85*decay*power})`;
        ctx.fillRect(0,0,w,h);
        ctx.restore();
      }
    } else if(mode==="hblur-whip-flash") {
      // ml-OEIOwF5k: Horizontal Blur Whip + Shake + White Flash (no zoom)
      const smear=setting*w/1280;
      const src=p<.45?first:second;
      const shift=p<.45 ? -cubicIn(p/.45)*w*.28 : (1-cubicOut((p-.45)/.55))*w*.28;
      draw(ctx,src,w,h,1);
      draw(ctx,src,w,h,1,0,1,shift,0);
      ctx.save();
      for(let i=1;i<=5;i++) {
        draw(ctx,src,w,h,1,0,wave*.16,shift+(i-3)*smear*wave*.65,0);
      }
      const flash=Math.exp(-(((p-.45)*7)**2))*.72;
      ctx.fillStyle=`rgba(255,255,255,${flash})`;
      ctx.fillRect(0,0,w,h);
      ctx.restore();
    } else if(mode==="vortex-cutout-aura") {
      // ml-OEIOwF5k: Vortex Cutout Aura
      const glow=setting/100;
      const u=cubicOut(unit(p/.8));
      const baseAlpha=p>.76 ? cubicOut((p-.76)/.24) : 0;
      draw(ctx,first,w,h,1+.04*u);
      if(baseAlpha>0) draw(ctx,second,w,h,1,0,baseAlpha);
      ctx.save();
      ctx.translate(w/2,h/2+h*.25*(1-u));
      ctx.rotate(p*Math.PI*3);
      ctx.globalCompositeOperation="screen";
      for(let r=0;r<4;r++) {
        ctx.strokeStyle=`rgba(120,225,255,${(.55-r*.1)*wave*glow})`;
        ctx.lineWidth=Math.max(2,h*.012);
        ctx.beginPath();
        ctx.arc(0,0,Math.min(w,h)*(.22+r*.07)*(0.5+0.6*u),r*1.1,r*1.1+Math.PI*1.35);
        ctx.stroke();
      }
      ctx.restore();
      drawCutoutSubject(ctx,second,w,h,0,h*.52*(1-u),.72+.28*u,0,1-baseAlpha*.5,wave*.25*glow);
    } else if(mode==="manga-radial-flash") {
      // 2pCGz4XCQVE: Spider-Man Radial-Blur Speed-Flash Cutout
      const burst=setting/100;
      const src=p<.5?first:second;
      draw(ctx,src,w,h,1+.16*wave*burst);
      ctx.save();
      for(let i=1;i<=6;i++) {
        draw(ctx,src,w,h,1+(.08*i)*wave*burst,0,wave*.12*burst);
      }
      // Inverted mirror strip flash
      if(p>.32 && p<.68) {
        ctx.save();
        ctx.globalAlpha=wave*.38*burst;
        ctx.translate(w,0);ctx.scale(-1,1);
        ctx.drawImage(second,0,0,w,h);
        ctx.restore();
      }
      drawCutoutSubject(ctx,second,w,h,0,0,1+.06*(1-p),0,cubicOut(unit(p*1.6)),0);
      const flash=Math.exp(-(((p-.5)*6.5)**2))*.85*burst;
      ctx.fillStyle=`rgba(255,255,255,${flash})`;
      ctx.fillRect(0,0,w,h);
      ctx.restore();
    } else if(mode==="dual-split-slide") {
      // 8VTit8xLmkU: Horizontal Dual-Split Opposite Slide (Cubic Out)
      const u=cubicOut(p);
      draw(ctx,second,w,h,1);
      const shift=w*u;
      ctx.save();
      ctx.drawImage(first,0,0,w,h/2,-shift,0,w,h/2);
      ctx.drawImage(first,0,h/2,w,h/2,shift,h/2,w,h/2);
      if(setting>0 && u>0.01 && u<0.99) {
        ctx.fillStyle=`rgba(0,0,0,${.28*(1-u)})`;
        ctx.fillRect(0,h/2-setting/2,w,setting);
      }
      ctx.restore();
    } else if(mode==="pillar-object-wipe") {
      // CrqKi3gTouA: Feathered Pillar Object Wipe
      const rad=(setting*Math.PI)/180;
      const u=cubicInOut(p);
      draw(ctx,first,w,h,1);
      ctx.save();
      const cx=w*(1.25-1.5*u);
      ctx.translate(cx,h/2);
      ctx.rotate(rad);
      ctx.beginPath();
      ctx.rect(0,-h*1.5,w*2.5,h*3);
      ctx.clip();
      ctx.rotate(-rad);
      ctx.translate(-cx,-h/2);
      draw(ctx,second,w,h,1);
      ctx.restore();
      // Subtle soft pillar shadow along edge
      ctx.save();
      ctx.translate(cx,h/2);
      ctx.rotate(rad);
      const grad=ctx.createLinearGradient(-w*.08,0,w*.08,0);
      grad.addColorStop(0,"rgba(0,0,0,0)");
      grad.addColorStop(.5,`rgba(0,0,0,${.45*wave})`);
      grad.addColorStop(1,"rgba(0,0,0,0)");
      ctx.fillStyle=grad;
      ctx.fillRect(-w*.08,-h*1.5,w*.16,h*3);
      ctx.restore();
    } else if(mode==="speed-ramp-flash-blur") {
      // CrqKi3gTouA: Speed-Ramp Flash Out / Flash In + Heavy Motion Blur
      const blurStrength=setting/100;
      const src=p<.5?first:second;
      const vel=wave**1.5;
      const scale=p<.5 ? 1+.28*cubicIn(p*2) : 1+.28*(1-cubicOut((p-.5)*2));
      draw(ctx,src,w,h,scale);
      ctx.save();
      for(let i=1;i<=5;i++) {
        draw(ctx,src,w,h,scale*(1-.03*i*vel*blurStrength),0,vel*.15*blurStrength,(i-3)*w*.012*vel*blurStrength,0);
      }
      ctx.globalCompositeOperation="screen";
      ctx.fillStyle=`rgba(255,255,255,${unit(.7*blurStrength*Math.exp(-(((p-.5)*11)**2)))})`;
      ctx.fillRect(0,0,w,h);
      ctx.restore();
    } else if(mode==="dip-black-pace") {
      // CrqKi3gTouA: Dip-to-Black Pace Shift
      const hold=setting/100;
      const half=(1-hold)/2;
      ctx.fillStyle="#000000";
      ctx.fillRect(0,0,w,h);
      if(p<half) {
        draw(ctx,first,w,h,1,0,1-cubicInOut(p/half));
      } else if(p>1-half) {
        draw(ctx,second,w,h,1,0,cubicInOut((p-(1-half))/half));
      }
    }
    return true;
  };
}
