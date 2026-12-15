import type { CanvasContext } from "./title-canvas";

type Point = { x: number; y: number };
type Path = { points: Point[]; length: number };
type GlyphPath = {
  mask: OffscreenCanvas | HTMLCanvasElement;
  paths: Path[];
  size: number;
  width: number;
  centerY: number;
  buffer: OffscreenCanvas | HTMLCanvasElement;
};

const templates = new Map<string,GlyphPath>();
const surface = (w: number, h: number) => {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w,h);
  const canvas = document.createElement("canvas");
  canvas.width=w; canvas.height=h;
  return canvas;
};

function outline(mask: Uint8Array, w: number, h: number): Point[][] {
  const stride = w + 1;
  const neighbors = new Map<number,number[]>();
  const add = (a: number,b: number) => {
    const list = neighbors.get(a) ?? [];
    list.push(b);
    neighbors.set(a,list);
  };
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){
    const i=y*w+x;
    if(!mask[i]) continue;
    const a=y*stride+x, b=a+1, c=b+stride, d=a+stride;
    if(!mask[i-w]) add(a,b);
    if(!mask[i+1]) add(b,c);
    if(!mask[i+w]) add(c,d);
    if(!mask[i-1]) add(d,a);
  }
  const paths: Point[][]=[];
  for(const start of [...neighbors.keys()].sort((a,b)=>a%stride-b%stride || a-b)) {
    while(neighbors.get(start)?.length) {
      const steps:Point[]=[];
      let at=start;
      do {
        steps.push({x:at%stride,y:Math.floor(at/stride)});
        const next=neighbors.get(at)?.pop();
        if(next===undefined)break;
        at=next;
      } while(at!==start);
      if(at===start)steps.push(steps[0]);
      if(steps.length>6)paths.push(steps);
    }
  }
  return paths;
}

function inkPath(source: Uint8Array, w: number, h: number): Point[][] {
  const pixels=source.slice();
  const offsets=[-w,-w+1,1,w+1,w,w-1,-1,-w-1];
  const around = (at: number) => offsets.map((step)=>pixels[at+step]);
  // Reduce the ink silhouette to connected centerlines while preserving corners.
  for(let pass=0;pass<30;pass++) {
    let changes=0;
    for(let mode=0;mode<2;mode++){
      const remove:number[]=[];
      for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){
        const at=y*w+x;
        if(!pixels[at])continue;
        const parts=around(at);
        const count=parts.reduce((sum,item)=>sum+item,0);
        if(count<2 || count>6)continue;
        const steps=parts.filter((p,i)=>p===0 && parts[(i+1)%8]===1).length;
        if(steps!==1)continue;
        const [top,,right,,bottom,,left]=parts;
        if(mode===0 ? top*right*bottom || right*bottom*left : top*right*left || top*bottom*left)continue;
        remove.push(at);
      }
      for(const at of remove)pixels[at]=0;
      changes+=remove.length;
    }
    if(!changes)break;
  }
  const path:Point[][]=[];
  const nodes=[...pixels.keys()].filter((at)=>pixels[at]).sort((a,b)=>a%w-b%w || a-b);
  const degree=(at:number)=>offsets.reduce((sum,step)=>sum+pixels[at+step],0);
  // Visit endpoints first. A branch that was not reached starts a separate pen stroke.
  const starts=[...nodes.filter((at)=>degree(at)<=1),...nodes];
  for(const node of starts){
    if(!pixels[node])continue;
    const line:Point[]=[];
    let at:number|undefined=node;
    while(at!==undefined){
      line.push({x:at%w,y:Math.floor(at/w)});
      pixels[at]=0;
      const here:number=at;
      at=offsets.map((delta)=>here+delta).filter((candidate)=>pixels[candidate])
        .sort((a,b)=>degree(a)-degree(b))[0];
    }
    if(line.length)path.push(line);
  }
  return path;
}

function glyphPath(text: string, family: string, pen: boolean) {
  const key=`${pen?1:0}:${family}:${text}`;
  const known=templates.get(key);
  if(known) return known;
  const size=64;
  const start=surface(8,8).getContext("2d") as CanvasRenderingContext2D;
  start.font=`650 ${size}px ${family}`;
  const width=Math.min(1600,Math.max(20,Math.ceil(start.measureText(text).width+size*.6)));
  const height=96, centerY=height/2;
  const mask=surface(width,height);
  const ctx=mask.getContext("2d",{willReadFrequently:true}) as CanvasRenderingContext2D;
  ctx.font=start.font;
  ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#fff";
  ctx.fillText(text,width/2,centerY,width-4);
  const data=ctx.getImageData(0,0,width,height).data;
  const raster=new Uint8Array(width*height);
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++)raster[y*width+x]=Number(data[4*(y*width+x)+3]>116);
  const paths=(pen ? inkPath(raster,width,height) : outline(raster,width,height)).map((points)=>({
    points,length:points.slice(1).reduce((sum,point,index)=>sum+Math.hypot(point.x-points[index].x,point.y-points[index].y),1),
  }));
  const path={mask,paths,width,centerY,size,buffer:surface(width,height)};
  templates.set(key,path);
  if(templates.size>160)templates.delete(templates.keys().next().value!);
  return path;
}

export function drawTitleTrace(ctx:CanvasContext,text:string,x:number,y:number,family:string,size:number,
  phase:number,ink:string,style:"laser"|"ink"|"chalk",pressure:number) {
  const glyph=glyphPath(text,family,style!=="laser");
  const brush=glyph.buffer.getContext("2d") as CanvasRenderingContext2D;
  const width=glyph.width,height=glyph.mask.height;
  brush.clearRect(0,0,width,height);
  brush.save();
  brush.lineCap="round";brush.lineJoin="round";brush.strokeStyle=ink;brush.fillStyle=ink;
  brush.lineWidth=style==="laser"?1.6:Math.max(3,pressure*glyph.size/size);
  let remaining=phase*glyph.paths.reduce((total,path)=>total+path.length,0);
  let end:Point|undefined;
  for(const path of glyph.paths){
    if(remaining<=0)break;
    const [first]=path.points;
    end=first;
    brush.beginPath();
    brush.moveTo(first.x,first.y);
    for(let i=1;i<path.points.length && remaining>0;i++){
      const next=path.points[i],start=path.points[i-1];
      const length=Math.hypot(next.x-start.x,next.y-start.y);
      const part=Math.min(1,remaining/Math.max(.0001,length));
      end={x:start.x+(next.x-start.x)*part,y:start.y+(next.y-start.y)*part};
      brush.lineTo(end.x,end.y);
      remaining-=length;
    }
    brush.stroke();
    if(path.points.length===1){brush.beginPath();brush.arc(first.x,first.y,brush.lineWidth/2,0,2*Math.PI);brush.fill();}
    remaining--;
  }
  if(style!=="laser"){
    brush.globalCompositeOperation="destination-in";
    brush.drawImage(glyph.mask,0,0);
  }
  brush.restore();
  const ratio=size/glyph.size;
  ctx.save();
  if(style==="laser"){ctx.shadowColor=ink;ctx.shadowBlur=size*.27;}
  ctx.drawImage(glyph.buffer,x-width*ratio/2,y-glyph.centerY*ratio,width*ratio,height*ratio);
  ctx.restore();
  return end ? {x:x+(end.x-width/2)*ratio,y:y+(end.y-glyph.centerY)*ratio}:undefined;
}
