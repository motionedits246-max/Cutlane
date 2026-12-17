import type { Decoration, RichTitle } from "./rich-title";
import { extractTextThemeMotion, type TextThemeMotion } from "./text-theme-motion";

export const TEXT_THEME_MAX_BYTES = 16 * 1024;
export const TEXT_THEME_EXAMPLE = `<style>
.title { color: #f5f7ff; font-family: sans-serif; font-size: 8%; text-align: center; }
.accent { color: #71d5e4; }
@keyframes rise {
  0% { opacity: 0; transform: translate(0%, 8%); }
  24% { opacity: 1; transform: translate(0%, 0%); }
  100% { opacity: 1; transform: translate(0%, 0%); }
}
</style>
<div class="title"><span class="accent">LIVE · </span><span>{{text}}</span></div>`;
export const TEXT_THEME_CAPTION_EXAMPLE = `<style>
.caption { color: #ffffff; font-size: 6%; text-align: center; background-color: #101923; }
.words { -cutlane-word-colors: #7ce7ff #ffeaa2 #ffffff; -cutlane-decoration: shadow; -cutlane-accent: #061524; }
</style>
<div class="caption"><span class="words">{{text}}</span></div>`;
export const TEXT_THEME_XML_EXAMPLE = exportTextThemeXml(TEXT_THEME_CAPTION_EXAMPLE);

const properties = ["color", "font-family", "font-size", "text-align", "background-color", "-cutlane-decoration",
  "-cutlane-accent", "-cutlane-word-colors"] as const;
type Property = typeof properties[number];
type Css = Partial<Record<Property, string>>;
type Paint = { color: string; accent: string; style: Decoration; palette?: string[] };
type Token = { paint: Paint; literal?: string };
export type CompiledTextTheme = {
  text: string; color: string; fontSize?: number; textBox?: boolean;
  textVisual: { rich: RichTitle; align?: "left"|"center"|"right"; font?: "sans"|"serif"|"mono"; boxColor?: string };
};
export type TextTheme = { tokens: Token[]; base: Omit<CompiledTextTheme,"text"|"textVisual">;
  visual: Omit<CompiledTextTheme["textVisual"],"rich">; direction: RichTitle["direction"]; motion?: TextThemeMotion };
const entities: Record<string,string> = { amp:"&", lt:"<", gt:">", quot:'"', apos:"'", nbsp:"\u00a0" };
const decorations = { fill:"Fill", stroke:"Stroke", shadow:"Shadow", glow:"Glow", gradient:"Gradient" } as const;
const fonts = { "sans-serif":"sans", serif:"serif", monospace:"mono" } as const;
const graphemes = new Intl.Segmenter(undefined, { granularity:"grapheme" });
const words = new Intl.Segmenter(undefined, { granularity:"word" });
function invalid(message: string): never { throw new Error(message); }
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|nbsp);|&/g,
  (_, key?: string) => key ? entities[key] : invalid("Use named HTML entities for special characters."));
function hex(value: string) {
  if (!/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)) invalid("Colors must use #RGB or #RRGGBB.");
  return value.length === 4 ? "#" + [...value.slice(1)].map(c => c+c).join("") : value;
}
function declarations(source: string): Css {
  const out: Css = {};
  for (const item of source.split(";")) {
    if (!item.trim()) continue;
    const match = /^\s*([\w-]+)\s*:\s*([^:;]+?)\s*$/.exec(item);
    if (!match) invalid("Invalid CSS declaration.");
    const p = match[1].toLowerCase() as Property;
    if (!properties.includes(p) || Object.hasOwn(out,p)) invalid("Unsupported or repeated CSS property.");
    let value = match[2].toLowerCase();
    if (p === "color" || p === "background-color" || p === "-cutlane-accent") value = hex(value);
    else if (p === "-cutlane-word-colors") {
      const colors = value.split(/\s+/);
      if (colors.length < 2 || colors.length > 6) invalid("Use two to six colors for the word palette.");
      value = colors.map(hex).join(" ");
    } else if (p === "font-family" && !Object.hasOwn(fonts,value)) invalid("Font must be sans-serif, serif or monospace.");
    else if (p === "text-align" && !["left","center","right"].includes(value)) invalid("Unsupported text alignment.");
    else if (p === "font-size" && (!/^\d{1,2}(?:\.\d{1,2})?%$/.test(value)
        || Number(value.slice(0,-1))<3 || Number(value.slice(0,-1))>20)) invalid("Font size must be 3%–20% of frame height.");
    else if (p === "-cutlane-decoration" && !Object.hasOwn(decorations,value)) invalid("Unsupported text decoration.");
    out[p] = value;
  }
  return out;
}
function classesFrom(source: string) {
  const classes = new Map<string,Css>();
  let css = source.trim();
  while (css) {
    const m = /^\.([a-z][a-z0-9_-]{0,39})\s*\{([^{}]*)\}/i.exec(css);
    if (!m || classes.has(m[1]) || classes.size>=32) invalid("Use up to 32 distinct .class rules.");
    classes.set(m[1], declarations(m[2]));
    css = css.slice(m[0].length).trim();
  }
  return classes;
}
function element(source: string, classes: Map<string,Css>, root: boolean) {
  let remaining = source;
  const seen = new Set<string>();
  let names: string[] = [];
  let inline = "";
  let direction: RichTitle["direction"] = "auto";
  while (remaining.trim()) {
    const match = /^\s+(class|style|dir)\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)')/.exec(remaining);
    if (!match || seen.has(match[1])) invalid("Use quoted class or style, and optional dir on the div.");
    const value = decode(match[2]??match[3]);
    seen.add(match[1]);
    if (match[1]==="class") {
      names = value.trim().split(/\s+/);
      if (names.length>8 || names.some(n=>!classes.has(n))) invalid("Each class must match a declared .class.");
    } else if (match[1]==="style") inline = value;
    else {
      if (!root || (value!=="auto" && value!=="ltr" && value!=="rtl")) invalid("Use dir=auto, ltr or rtl on the div.");
      direction = value;
    }
    remaining = remaining.slice(match[0].length);
  }
  const css: Css = Object.assign({},...names.map(n=>classes.get(n)),declarations(inline));
  if (!root && Object.keys(css).some(p=>!["color","-cutlane-decoration","-cutlane-accent","-cutlane-word-colors"].includes(p))) {
    invalid("Font, alignment and background belong on the div.");
  }
  return { css, direction };
}
function blend(base: Paint, css: Css): Paint {
  return { color:css.color??base.color, accent:css["-cutlane-accent"]??base.accent,
    style:css["-cutlane-decoration"] ? decorations[css["-cutlane-decoration"] as keyof typeof decorations] : base.style,
    palette:css["-cutlane-word-colors"]?.split(" ")??base.palette };
}
export function exportTextThemeXml(html: string) {
  if (html.includes("]]>")) invalid("CDATA terminators cannot be included in a theme.");
  return `<cutlane-text-theme version="1"><![CDATA[\n${html.trim()}\n]]></cutlane-text-theme>`;
}

export function parseTextTheme(source: string): TextTheme {
  if (source.length>TEXT_THEME_MAX_BYTES || new TextEncoder().encode(source).length>TEXT_THEME_MAX_BYTES) {
    invalid("Text themes must be 16 KiB or less.");
  }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/u.test(source)) invalid("Invalid text theme character.");
  let html = source.replace(/^\uFEFF/,"").trim();
  html = html.replace(/^<\?xml[ \t]+version=(?:"1\.0"|'1\.0')(?:[ \t]+encoding=(?:"UTF-8"|'UTF-8'))?[ \t]*\?>\s*/,"");
  if (html.startsWith("<cutlane-text-theme")) {
    const m = /^<cutlane-text-theme\s+version=(?:"1"|'1')\s*>\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*<\/cutlane-text-theme\s*>$/.exec(html);
    if (!m || m[1].includes("]]>")) invalid("Use a version 1 cutlane-text-theme root with one CDATA section.");
    html = m[1].trim();
  }
  const sheet = /^<style\s*>([\s\S]*?)<\/style\s*>/.exec(html);
  const { css: stylesheet, motion } = extractTextThemeMotion(sheet?.[1]??"");
  const classes = classesFrom(stylesheet);
  if (sheet) html = html.slice(sheet[0].length).trim();
  const root = /^<div(?:([\s][^<>]*))?>([\s\S]*)<\/div\s*>$/.exec(html);
  if (!root) invalid("Use one root div after the optional style block.");
  const { css, direction } = element(root[1]??"",classes,true);
  const stack = [blend({color:"#ffffff",accent:"#111113",style:"Fill"},css)];
  const tokens: Token[] = [];
  const emit = (literal: string) => { if (literal) tokens.push({literal,paint:stack.at(-1)!}); };
  let slots = 0, tags = 0;
  for (let input=root[2];input;) {
    if (++tags>256) invalid("Theme markup has too many parts.");
    if (!input.startsWith("<")) {
      const at = input.indexOf("<");
      const raw = input.slice(0,at<0?undefined:at);
      input = input.slice(raw.length);
      if (/^[ \t\r\n]+$/.test(raw) && /[\r\n]/.test(raw)) continue;
      const parts = decode(raw).replace(/[ \t\r\n]+/g," ").split("{{text}}");
      for(let i=0;i<parts.length;i++) {
        if (/\{\{|\}\}/.test(parts[i])) invalid("Only the {{text}} placeholder is supported.");
        if(i) { slots++;tokens.push({paint:stack.at(-1)!}); }
        emit(parts[i]);
      }
    } else {
      const m=/^(?:<span(?:([\s][^<>]*))?>|<\/span\s*>|<br\s*\/?>)/.exec(input);
      if(!m) invalid("Only span and br elements are supported inside the div.");
      input=input.slice(m[0].length);
      if(m[0].startsWith("</")) {
        if(stack.length===1) invalid("Unexpected closing span.");
        stack.pop();
      } else if(m[0].startsWith("<br")) emit("\n");
      else {
        if(stack.length>=9) invalid("Use no more than eight nested spans.");
        stack.push(blend(stack.at(-1)!,element(m[1]??"",classes,false).css));
      }
    }
  }
  if(stack.length!==1||slots!==1) invalid("Close every span and include {{text}} exactly once.");
  return { tokens, direction, motion,
    base:{color:stack[0].color,...(css["font-size"]&&{fontSize:Number(css["font-size"].slice(0,-1))}),
      ...(css["background-color"]&&{textBox:true})},
    visual:{...(css["text-align"]&&{align:css["text-align"] as CompiledTextTheme["textVisual"]["align"]}),
      ...(css["font-family"]&&{font:fonts[css["font-family"] as keyof typeof fonts]}),
      ...(css["background-color"]&&{boxColor:css["background-color"]})} };
}

export function compileTextTheme(theme: TextTheme, dynamicText: string): CompiledTextTheme {
  let text="";
  const raw: RichTitle["spans"]=[];
  for(const token of theme.tokens) {
    const value=token.literal??dynamicText;
    if(!value) continue;
    const from=text.length;
    text+=value;
    if(text.length>6000) invalid("Styled text is limited to 6000 UTF-16 units.");
    const { palette, ...paint }=token.paint;
    if(token.literal!==undefined||!palette) raw.push({...paint,from,to:text.length});
    else {
      let word=-1;
      for(const {segment,index,isWordLike} of words.segment(value)) {
        if(isWordLike) word++;
        raw.push({...paint,color:palette[Math.max(word,0)%palette.length],from:from+index,to:from+index+segment.length});
      }
    }
  }
  const spans: RichTitle["spans"]=[];
  let last=0;
  for(const {index,segment} of graphemes.segment(text)) {
    while(raw[last].to<=index) last++;
    const {style,color,accent}=raw[last];
    const prior=spans.at(-1), to=index+segment.length;
    if(prior&&prior.style===style&&prior.color===color&&prior.accent===accent) prior.to=to;
    else {
      if(spans.length>=128) invalid("Use at most 128 styled text ranges per title or caption.");
      spans.push({from:index,to,style,color,accent});
    }
  }
  return {text,...theme.base,textVisual:{...theme.visual,rich:{direction:theme.direction,path:"straight",spans}}};
}
