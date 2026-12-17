import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, CodeXml, Copy, FileUp, Play, Pause, Save, Trash2 } from "lucide-react";
import { emptyProject, newClip, type Clip } from "./model";
import { paintAdvancedTitle } from "./title-canvas";
import { applyCaptionTheme, applyCompiledCaptionTheme, captionThemeRecipes } from "./caption-theme-recipes";
import { compileTextTheme, exportTextThemeXml, parseTextTheme, TEXT_THEME_CAPTION_EXAMPLE, TEXT_THEME_EXAMPLE,
  TEXT_THEME_MAX_BYTES, type TextTheme } from "./text-theme-format";
import { applyTextThemeMotion } from "./text-theme-motion";
import "./text-theme-panel.css";

export type TextThemeChoice = { builtin: string } | { code: string };
export type ThemeMode = "title" | "caption";
type Stored = { id: string; name: string; code: string };
const bound = 32;
const sampleCue = "Good edits make every word count.";
const sampleTitle = "Make every frame count";
const sampleLength = 4;
const sampleTrack = emptyProject().tracks.find(({kind})=>kind==="text")!;
const sampleWords = sampleCue.split(" ").map((text,index)=>({ text,start:index*.48+.18,end:index*.48+.57 }));
const errorText = (error:unknown) => error instanceof Error ? error.message : String(error);

function fromTheme(mode: ThemeMode, theme: TextTheme, clip: Clip): Clip {
  const style = compileTextTheme(theme,clip.text??"");
  if (mode==="caption") return applyTextThemeMotion(applyCompiledCaptionTheme(clip,style),theme.motion);
  const { textVisual,...fields } = style;
  return applyTextThemeMotion({ ...clip,...fields,
    ...(fields.text!==clip.text && {wordTiming:undefined}),
    textVisual:{...clip.textVisual, ...textVisual, animation:undefined, reveal:undefined} },theme.motion);
}
export function applyTextThemeChoice(mode: ThemeMode, choice: TextThemeChoice): (clip: Clip)=>Clip {
  if ("builtin" in choice) {
    const recipe=captionThemeRecipes.find(({id})=>id===choice.builtin);
    if (!recipe || mode!=="caption") throw new Error("This caption theme is not available.");
    return (clip)=>applyCaptionTheme(clip,recipe.style);
  }
  const theme=parseTextTheme(choice.code);
  if(mode==="caption" && compileTextTheme(theme,sampleCue).text!==sampleCue) {
    throw new Error("Keep caption text unchanged: put only {{text}} inside the styled spans, without extra words or line breaks.");
  }
  return (clip)=>fromTheme(mode,theme,clip);
}

const defaultCaptionThemeKey="cutlane.caption-theme.auto.v1";
export function readAutoCaptionTheme(): TextThemeChoice | undefined {
  try {
    const raw=localStorage.getItem(defaultCaptionThemeKey);
    if (!raw||raw.length>TEXT_THEME_MAX_BYTES*2+100) return undefined;
    const value=JSON.parse(raw);
    const choice:TextThemeChoice|undefined=typeof value?.builtin==="string" ? {builtin:value.builtin} :
      typeof value?.code==="string" ? {code:value.code} : undefined;
    if (choice) applyTextThemeChoice("caption",choice);
    return choice;
  } catch { return undefined; }
}

function vault(mode: ThemeMode) { return `cutlane.text-themes.v1.${mode}`; }
function readThemes(mode: ThemeMode):Stored[] {
  try {
    const raw=localStorage.getItem(vault(mode));
    if(!raw||raw.length>bound*(TEXT_THEME_MAX_BYTES*2+300)) return [];
    const data:unknown=JSON.parse(raw);
    if(!Array.isArray(data)) return [];
    return data.slice(0,bound).filter((item):item is Stored=> {
      try {
        if(!item||typeof item.id!=="string"||!/^[-\w]{1,80}$/.test(item.id)||typeof item.name!=="string"
          || !item.name.trim()||item.name.length>64||typeof item.code!=="string") return false;
        applyTextThemeChoice(mode,{code:item.code});
        return true;
      } catch { return false; }
    });
  } catch { return []; }
}

function LiveThemePreview({clip, name}:{clip:Clip;name:string}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const [time,setTime]=useState(.7);
  const [playing,setPlaying]=useState(false);
  useEffect(()=>{setTime(.7);setPlaying(false);},[name]);
  useEffect(()=>{
    if(!playing) return;
    const origin=performance.now(),from=time>=sampleLength-.03?0:time;
    let raf=0;
    const step=()=>{
      const next=Math.min(sampleLength-.001,from+(performance.now()-origin)/1000);
      setTime(next);
      if(next<sampleLength-.002) raf=requestAnimationFrame(step);
      else setPlaying(false);
    };
    raf=requestAnimationFrame(step);
    return ()=>cancelAnimationFrame(raf);
  },[playing]);
  useEffect(()=>{
    const ctx=canvas.current?.getContext("2d");
    if(!ctx) return;
    const gradient=ctx.createLinearGradient(0,0,640,360);
    gradient.addColorStop(0,"#24314a");gradient.addColorStop(.62,"#161b2a");gradient.addColorStop(1,"#282638");
    ctx.fillStyle=gradient;ctx.fillRect(0,0,640,360);
    paintAdvancedTitle(ctx,clip,time);
  },[clip,time]);
  return <div className="theme-preview">
    <canvas ref={canvas} width={640} height={360} aria-label={`Preview ${name}`} role="img" />
    <div className="theme-actions">
      <button type="button" className="subtle" aria-label={playing?"Pause theme preview":"Play theme preview"} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={15}/>:<Play size={15}/>}</button>
      <input type="range" min={0} max={sampleLength-.001} step={.01} value={time} aria-label="Theme preview time"
        onChange={(event)=>{setPlaying(false);setTime(Number(event.currentTarget.value));}} />
      <output>{time.toFixed(2)} s</output>
    </div>
  </div>;
}

export function TextThemePanel({mode, count, countSelected=0, apply, addTitle, openGuide}:{
  mode:ThemeMode;count:number;countSelected?:number;
  apply:(choice:TextThemeChoice,scope:"all"|"selected")=>string;
  addTitle?:(choice:TextThemeChoice,text:string)=>string;
  openGuide:()=>void;
}) {
  const [saved,setSaved]=useState(()=>readThemes(mode));
  const [builtin,setBuiltin]=useState(mode==="caption"?captionThemeRecipes[0]?.id:undefined);
  const [name,setName]=useState(mode==="caption"?"My caption theme":"My title theme");
  const [code,setCode]=useState(mode==="caption"?TEXT_THEME_CAPTION_EXAMPLE:TEXT_THEME_EXAMPLE);
  const [selectedId,setSelectedId]=useState<string>();
  const [titleText,setTitleText]=useState(sampleTitle);
  const [scope,setScope]=useState<"all"|"selected">("all");
  const [status,setStatus]=useState<{text:string;error?:boolean}>();
  const [copyFallback,setCopyFallback]=useState("");
  const [automatic,setAutomatic]=useState(readAutoCaptionTheme);
  const fileInput=useRef<HTMLInputElement>(null);
  const codeInput=useRef<HTMLTextAreaElement>(null);
  const choice=useMemo<TextThemeChoice>(()=>builtin?{builtin}:{code},[builtin,code]);
  const validation=useMemo(()=>{
    try {
      const sample:Clip={...newClip(sampleTrack,0),length:sampleLength,text:mode==="caption"?sampleCue:titleText,
        y:mode==="caption"?24:0,fontSize:mode==="caption"?5:8,...(mode==="caption"&&{caption:true,wordTiming:sampleWords})};
      return {clip:applyTextThemeChoice(mode,choice)(sample)};
    } catch(error){return {error:errorText(error)};}
  },[mode,choice,titleText]);
  const activeName=builtin?captionThemeRecipes.find(({id})=>id===builtin)?.name??"Caption theme":name.trim()||"Custom theme";
  const report=(text:string,error=false)=>setStatus({text,error});
  const persist=(next:Stored[])=>{localStorage.setItem(vault(mode),JSON.stringify(next));setSaved(next);};
  const edit=()=>{setBuiltin(undefined);setSelectedId(undefined);setStatus(undefined);requestAnimationFrame(()=>codeInput.current?.focus());};
  async function importTheme(file?:File) {
    if(!file) return;
    try{
      if(file.size>TEXT_THEME_MAX_BYTES) throw new Error("Text themes must be 16 KiB or less.");
      const text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
      applyTextThemeChoice(mode,{code:text});
      setCode(text);setName(file.name.replace(/\.(html?|xml|txt)$/i,"").slice(0,64));edit();
      report("Imported code. Preview it before applying.");
    }catch(error){report(errorText(error),true);}
  }
  function save() {
    try{
      const clean=name.trim();
      if(!clean||clean.length>64) throw new Error("Use a theme name of 1–64 characters.");
      applyTextThemeChoice(mode,{code});
      if(!selectedId&&saved.length>=bound) throw new Error("Remove a saved theme before adding another.");
      if(saved.some(item=>item.id!==selectedId&&item.name.toLocaleLowerCase()===clean.toLocaleLowerCase())) throw new Error("A theme already uses that name.");
      const id=selectedId??crypto.randomUUID();
      persist([{id,name:clean,code},...saved.filter(item=>item.id!==id)]);setSelectedId(id);
      report(`Saved “${clean}” on this computer.`);
    }catch(error){report(errorText(error),true);}
  }
  async function copy(asXml:boolean) {
    try{
      const text=asXml&&!/^\s*(?:<\?xml[\s\S]*?\?>\s*)?<cutlane-text-theme\b/.test(code)?exportTextThemeXml(code):code;
      applyTextThemeChoice(mode,{code:text});
      try{await navigator.clipboard.writeText(text);setCopyFallback("");report(asXml?"XML copied.":"Theme code copied.");}
      catch{setCopyFallback(text);report("Select and copy the code below.");}
    }catch(error){report(errorText(error),true);}
  }
  const targets=mode==="title"?count:scope==="selected"?countSelected:count;
  return <section className="text-theme-panel" aria-label={mode==="title"?"Title theme editor":"Caption theme editor"}>
    <header className="theme-heading">
      <p>{mode==="caption"?"Style your captions without changing their words or timestamps.":"Style a title with pasteable HTML/CSS or Cutlane XML. Motion remains editable on the timeline."}</p>
      <button type="button" className="subtle" onClick={openGuide}><BookOpen size={14}/> XML guide</button>
    </header>
    {mode==="caption"&&<div className="theme-palette" aria-label="Built-in caption themes">
      {captionThemeRecipes.map((item)=><button type="button" className="subtle" key={item.id} aria-pressed={builtin===item.id}
        title={item.description} onClick={()=>{setBuiltin(item.id);setStatus(undefined);}}>
        <i aria-hidden="true" style={{color:item.style.color,background:item.style.boxColor}}>Aa</i><span>{item.name}</span>
      </button>)}
    </div>}
    <div className="theme-actions">
      {mode==="caption"&&<button type="button" className="subtle" aria-pressed={!builtin} onClick={edit}><CodeXml size={14}/> Custom theme</button>}
      <button type="button" className="subtle" onClick={()=>fileInput.current?.click()}><FileUp size={14}/> Import HTML / XML</button>
      <input ref={fileInput} type="file" hidden aria-label="Import theme file" accept=".html,.htm,.xml,.txt,text/html,application/xml,text/plain"
        onChange={(event)=>{const file=event.currentTarget.files?.[0];event.currentTarget.value="";void importTheme(file);}}/>
      {!!saved.length&&<select aria-label="Saved themes" value={builtin?"":selectedId??""} onChange={(event)=>{
        const item=saved.find(({id})=>id===event.currentTarget.value);
        if(item){setBuiltin(undefined);setSelectedId(item.id);setName(item.name);setCode(item.code);setStatus(undefined);}
      }}>
        <option value="">Saved themes</option>
        {saved.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}
      </select>}
    </div>
    {mode==="title"&&<label className="theme-title-text">Preview / new title text
      <input value={titleText} maxLength={1000} onChange={(event)=>setTitleText(event.currentTarget.value)}/>
    </label>}
    <div className="theme-layout">
      {!builtin&&<div className="theme-code">
        <label>Theme name <input value={name} maxLength={64} onChange={(event)=>setName(event.currentTarget.value)}/></label>
        <label>HTML or XML <textarea ref={codeInput} value={code} maxLength={TEXT_THEME_MAX_BYTES} rows={11} spellCheck={false}
          onChange={(event)=>setCode(event.currentTarget.value)}/></label>
        <div className="theme-actions">
          <button type="button" className="subtle" onClick={save} disabled={!!validation.error}><Save size={14}/> Save theme</button>
          <button type="button" className="subtle" onClick={()=>void copy(false)} disabled={!!validation.error}><Copy size={14}/> Copy code</button>
          <button type="button" className="subtle" onClick={()=>void copy(true)} disabled={!!validation.error}>Copy as XML</button>
          {!!selectedId&&<button type="button" className="subtle" onClick={()=>{
            try{persist(saved.filter(({id})=>id!==selectedId));setSelectedId(undefined);report("Removed saved theme.");}
            catch(error){report(errorText(error),true);}
          }} aria-label="Remove saved theme"><Trash2 size={14}/></button>}
        </div>
        {copyFallback&&<textarea aria-label="Theme code to copy" readOnly value={copyFallback} rows={5} onFocus={(event)=>event.currentTarget.select()}/>}
      </div>}
      {validation.clip ? <LiveThemePreview clip={validation.clip} name={activeName}/> : <p className="theme-error" role="alert">{validation.error}</p>}
    </div>
    {mode==="caption"&&<div className="theme-actions">
      <button type="button" className="subtle" disabled={!!validation.error} onClick={()=>{
        try{
          localStorage.setItem(defaultCaptionThemeKey,JSON.stringify(choice));
          setAutomatic(choice);report("This theme will style your next auto captions.");
        }catch(error){report(errorText(error),true);}
      }}>Use for new auto captions</button>
      {automatic&&<button type="button" className="subtle" onClick={()=>{
        try{
          localStorage.removeItem(defaultCaptionThemeKey);setAutomatic(undefined);report("New auto captions will use the default style.");
        }catch(error){report(errorText(error),true);}
      }}>Clear auto-caption theme</button>}
    </div>}
    <div className="theme-actions theme-apply">
      {mode==="caption"&&<select aria-label="Caption theme scope" value={scope} onChange={(event)=>setScope(event.currentTarget.value as "all"|"selected")}>
        <option value="all">All unlocked caption clips</option>
        <option value="selected">Selected caption clips</option>
      </select>}
      <button type="button" className="primary" disabled={!targets||!!validation.error} onClick={()=>{
        try{report(apply(choice,scope));}catch(error){report(errorText(error),true);}
      }}>Apply theme{targets>0&&mode==="caption"?` · ${targets}`:""}</button>
      {mode==="title"&&addTitle&&<button type="button" className="subtle" disabled={!titleText.trim()||!!validation.error}
        onClick={()=>{try{report(addTitle(choice,titleText));}catch(error){report(errorText(error),true);}}}>Add title at playhead</button>}
      {!targets&&<span className="minor-copy">{mode==="title"?"Select one unlocked title on the timeline.":"Generate, import, or select captions to apply a theme."}</span>}
    </div>
    {status&&<p className={status.error?"theme-error":"minor-copy"} role={status.error?"alert":"status"}>{status.text}</p>}
  </section>;
}
