import { Select } from "./select";
import { BookOpen, Braces, Clipboard, Eye, FileCode2, ListChecks, Sparkles, Type } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { XML_EFFECT_AI_PROMPT, XML_EFFECT_EXAMPLES, XML_EFFECT_KINDS, type XmlEffectKind } from "./xml-effect-preset";
import "./text-theme-guide.css";

const exampleInfo: Record<XmlEffectKind, { name: string; target: string }> = {
  clip: { name: "Clip effect", target: "Select one video or image clip." },
  text: { name: "Text animation", target: "Select one title clip." },
  audio: { name: "Audio effect", target: "Select one clip with sound." },
  transition: { name: "Transition", target: "Select two adjacent visual clips on the same unlocked video track." },
  sound: { name: "Sound effect", target: "Move the playhead to where you want the new WAV." },
};
const identity = (label: string) => label;

function CodeExample({ source, title, prompt, t }: { source: string; title: string; prompt: string; t: (label: string) => string }) {
  const [notice, setNotice] = useState("");
  const [manual, setManual] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { setNotice(""); setManual(""); }, [source]);
  useEffect(() => { if (manual) field.current?.select(); }, [manual]);

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setManual("");
      setNotice(t(label));
    } catch {
      setManual(text);
      setNotice(t("Clipboard access is unavailable. Copy the selected text below."));
    }
  }

  return <section className="ttg-example" aria-label={title}>
    <div className="ttg-example-toolbar">
      <strong className="ttg-code-label"><FileCode2 size={15} aria-hidden="true" /> {title}</strong>
      <button type="button" className="subtle" onClick={() => void copy(source, "Example copied.")}><Clipboard size={13} aria-hidden="true" /> {t("Copy example")}</button>
    </div>
    <pre dir="ltr" tabIndex={0} aria-label={t("Example code")}><code>{source}</code></pre>
    <div className="ttg-copy-footer">
      <button type="button" className="subtle" onClick={() => void copy(prompt, "AI prompt copied.")}>
        <Sparkles size={13} aria-hidden="true" /> {t("Copy AI prompt")}
      </button>
      {notice && <span role="status">{notice}</span>}
    </div>
    {manual && <textarea className="ttg-manual-copy" aria-label={t("Text to copy")} dir="ltr" ref={field} readOnly value={manual} />}
  </section>;
}

const themeExample = `<cutlane-text-theme version="1"><![CDATA[
<style>
  .title {
    color: #f5f7ff;
    font-family: sans-serif;
    font-size: 8%;
    text-align: center;
  }
  .accent { color: #71d5e4; }
</style>
<div class="title">
  <span class="accent">LIVE · </span><span>{{text}}</span>
</div>
]]></cutlane-text-theme>`;

const themeMotionExample = themeExample.replace("</style>", `  @keyframes rise {
    0% { opacity: 0; transform: translate(0%, 10%); animation-timing-function: ease-out; }
    25% { opacity: 1; transform: translate(0%, 0%); }
    100% { opacity: 1; transform: translate(0%, 0%); }
  }
</style>`);

const themePaletteExample = themeExample
  .replace("    text-align: center;", "    text-align: center;\n    -cutlane-word-colors: #ffcc33 #ffffff #52efc8;")
  .replace("  .accent { color: #71d5e4; }\n", "")
  .replace('<span class="accent">LIVE · </span><span>{{text}}</span>', "<span>{{text}}</span>");

function themePrompt(example: string) {
  return `Create one Cutlane text theme using the example below as the format. Return only the XML. Keep {{text}} exactly once so existing titles or captions are preserved. Use only div, span, br, simple class rules, and the supported styling shown. Return no scripts, links, media URLs, or external fonts. If animating, use at most one @keyframes block. Use 2–16 distinct percentage points including 0% and 100%, with the same transform and opacity channels in each frame. Use percent translations, unitless scale, rotation in degrees, and opacity 0–1. Do not include animation-name or duration.

${example}

My theme: [describe the look and how it should move]`;
}

export function TextThemeGuide({ t = identity }: { t?: (label: string) => string }) {
  const id = useId();
  const [topic, setTopic] = useState<"effects" | "theme">("effects");
  const [kind, setKind] = useState<XmlEffectKind>("clip");
  const [themeType, setThemeType] = useState<"static" | "palette" | "motion">("static");
  const chosenTheme = themeType === "motion" ? themeMotionExample : themeType === "palette" ? themePaletteExample : themeExample;

  return <section className="ttg" aria-labelledby={`${id}-intro`}>
    <header className="ttg-hero">
      <div className="ttg-mark"><BookOpen size={22} aria-hidden="true" /></div>
      <div>
        <div className="ttg-eyebrow">{t("CREATOR GUIDE")}</div>
        <h2 id={`${id}-intro`}>{t("Write presets for Cutlane")}</h2>
        <p>{t("Start with a working example, change one value, then preview the result before applying it.")}</p>
      </div>
    </header>

    <div className="ttg-topic" role="group" aria-label={t("Guide topics")}>
      <button type="button" className="subtle" aria-pressed={topic === "effects"} onClick={() => setTopic("effects")}>
        <Braces size={15} aria-hidden="true" /> {t("Effect XML")}
      </button>
      <button type="button" className="subtle" aria-pressed={topic === "theme"} onClick={() => setTopic("theme")}>
        <Type size={15} aria-hidden="true" /> {t("Title & caption themes")}
      </button>
    </div>

    {topic === "effects" ? <>
      <section className="ttg-card">
        <h3><ListChecks size={16} aria-hidden="true" /> {t("Make your first effect")}</h3>
        <ol>
          <li>{t("In the editor, open Presets → Library → New XML. Paste an example below, or use Import XML for a saved file.")}</li>
          <li>{t("Open Preview and scrub through the built-in sample. Show original compares it without changing your timeline.")}</li>
          <li>{t("Save the preset, select its matching timeline target, then use Apply in the Library.")}</li>
        </ol>
      </section>
      <section className="ttg-card ttg-reference">
        <div>
          <h3>{t("Version 1")}</h3>
          <p>{t("The original clip format. Works on video and images; set a look or property, or animate a transform.")}</p>
        </div>
        <div>
          <h3>{t("Version 2")}</h3>
          <p>{t("Adds a target kind: clip, text, audio, transition, or sound. Existing version 1 presets still work.")}</p>
          <p><code>{'<cutlane-effect version="2" kind="clip" …>'}</code></p>
        </div>
      </section>
      <div className="ttg-example-controls">
        <label htmlFor={`${id}-kind`}>{t("Choose an effect example")}</label>
        <Select id={`${id}-kind`} value={kind} onChange={(value) => setKind(value as XmlEffectKind)}>
          {XML_EFFECT_KINDS.map((key) => <option key={key} value={key}>{t(exampleInfo[key].name)}</option>)}
        </Select>
        <span>{t(exampleInfo[kind].target)}</span>
      </div>
      <CodeExample key="effect" source={XML_EFFECT_EXAMPLES[kind]} title={t("Preset XML")} prompt={XML_EFFECT_AI_PROMPT} t={t} />
      <details className="ttg-card ttg-details">
        <summary>{t("How to edit values and keyframes")}</summary>
        <ul>
          <li>{t("Keep the root tag and closing tag. Put each value in quotes. Use plain numbers without units in effect XML.")}</li>
          <li>{t("A keyframe at 0 starts the clip; a keyframe at 1 ends it. Every animated property needs a starting key and at least one other key.")}</li>
          <li>{t("Do not set and animate the same property in one preset. Escape an ampersand as &amp; and a double quote as &quot;.")}</li>
          <li>{t("Effect XML is a recipe, not Kotlin. It does not run scripts or fetch media from links. It is different from a timeline exchange file such as FCPXML.")}</li>
        </ul>
      </details>
    </> : <>
      <section className="ttg-card">
        <h3><Type size={16} aria-hidden="true" /> {t("Style the words you already have")}</h3>
        <p>{t("Keep {{text}} once in the template. Cutlane inserts the existing title or caption there, so you can change the style without retyping the words.")}</p>
        <p>{t("For a title, select its clip and open Media → Presets → Text themes. For captions, open Media → Captions → Caption themes.")}</p>
        <p>{t("Start with a div, then use spans for accents and br for a line break. Class rules and inline styles are limited to the options Cutlane can render.")}</p>
        <p>{t("Save or share it with the cutlane-text-theme wrapper. A text theme is separate from a cutlane-effect preset.")}</p>
      </section>
      <div className="ttg-topic" role="group" aria-label={t("Text theme example")}>
        <button type="button" className="subtle" aria-pressed={themeType === "static"} onClick={() => setThemeType("static")}>{t("Static style")}</button>
        <button type="button" className="subtle" aria-pressed={themeType === "palette"} onClick={() => setThemeType("palette")}>{t("Word colors")}</button>
        <button type="button" className="subtle" aria-pressed={themeType === "motion"} onClick={() => setThemeType("motion")}>{t("Animation")}</button>
      </div>
      <CodeExample key="theme" source={chosenTheme} title={t("Creative text theme XML")} prompt={themePrompt(chosenTheme)} t={t} />
      {themeType === "palette" && <section className="ttg-card">
        <h3>{t("Color each word")}</h3>
        <p>{t("Give -cutlane-word-colors two to six hex colors. Cutlane cycles through the palette word by word, without changing your text or caption timing.")}</p>
      </section>}
      {themeType === "motion" && <section className="ttg-card">
        <h3>{t("Time the animation")}</h3>
        <p>{t("Use one @keyframes block. Put 0% and 100% at the ends, and give each keyframe the same channels. In this example, the text rises and fades in during the first quarter, then holds still.")}</p>
        <p>{t("On a title clip, these points become editable Cutlane keyframes.")}</p>
      </section>}
      <section className="ttg-card">
        <h3><Eye size={16} aria-hidden="true" /> {t("Check it with real text")}</h3>
        <p>{t("Try it on a short title and a long two-line caption. Check readability against both bright and dark shots, and scrub over word highlights if your captions use them.")}</p>
        <p>{t("Themes use a small, local HTML/CSS-style format. They do not run as web pages and cannot load external fonts, links, or scripts.")}</p>
      </section>
    </>}
  </section>;
}
