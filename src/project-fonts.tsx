import { Select } from "./select";
import { useEffect, useState } from "react";
import { desktop, downloadGoogleFont, systemFontFamilies } from "./desktop";

const googleFonts = {
  inter: "Inter",
  "dm-sans": "DM Sans",
  "dm-serif-text": "DM Serif Text",
  "space-grotesk": "Space Grotesk",
  "noto-sans-devanagari": "Noto Sans Devanagari",
  "noto-sans-arabic": "Noto Sans Arabic",
} as const;
type GoogleFont = keyof typeof googleFonts;

export type ProjectFont = { id: string; name: string; data: string };
export type FontChoice = "mono" | "sans" | "serif" | `project:${string}` | `system:${string}`;
export function installedFont(choice?: string) {
  const name = choice?.startsWith("system:") ? choice.slice(7) : "";
  return name && name.length <= 100 && !/[\u0000-\u001f\u007f]/.test(name) ? name : undefined;
}
let listedFonts: Promise<string[]> | undefined;
export function useSystemFonts() {
  const [names, setNames] = useState<string[]>();
  useEffect(() => {
    if (!desktop) return;
    let active = true;
    listedFonts ??= systemFontFamilies().catch(() => {
      listedFonts = undefined;
      return [];
    });
    void listedFonts.then((names) => { if (active) setNames(names); });
    return () => { active = false; };
  }, []);
  return names;
}
const instances = new Map<string, Promise<FontFace>>();
export const customFont = (choice?: string) => choice && /^project:[a-f0-9]{24}$/.test(choice) ? choice.slice(8) : undefined;
export const faceName = (id: string) => `CutlaneProject-${id}`;

export async function readProjectFont(file: File): Promise<ProjectFont> {
  if (file.size < 4 || file.size > 4 * 1024 * 1024) throw new Error("Choose a font file up to 4 MB.");
  const data = await file.arrayBuffer();
  const head = new DataView(data).getUint32(0);
  if (![0x00010000, 0x4f54544f].includes(head)) throw new Error("Choose a TTF or OTF font.");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  const id = [...hash.slice(0, 12)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const bytes = new Uint8Array(data);
  let packed = "";
  for (let i = 0; i < bytes.length; i += 8192) packed += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const font = { id, name: file.name.replace(/\.[^.]+$/, "").slice(0, 120), data: btoa(packed) };
  await loadProjectFont(font);
  return font;
}

export function loadProjectFont(font: ProjectFont) {
  const existing = instances.get(font.id);
  if (existing) return existing;
  const face = (async () => {
    if (!/^[a-f0-9]{24}$/.test(font.id) || font.data.length > 5_600_000) throw new Error(`Invalid font ${font.name}.`);
    const decoded = Uint8Array.from(atob(font.data), (value) => value.charCodeAt(0));
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", decoded));
    if ([...hash.slice(0, 12)].map((byte) => byte.toString(16).padStart(2, "0")).join("") !== font.id)
      throw new Error(`The saved font ${font.name} is damaged.`);
    const face = await new FontFace(faceName(font.id), decoded).load();
    document.fonts.add(face);
    return face;
  })().catch((error) => { instances.delete(font.id); throw error; });
  instances.set(font.id, face);
  return face;
}

export function ProjectFonts({ fonts, add, remove, failures, localOnly }: {
  fonts: ProjectFont[]; add: (font: ProjectFont) => void; remove: (id: string) => void; failures: ReadonlySet<string>; localOnly: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [family, setFamily] = useState<GoogleFont>("inter");
  async function importFont(file: File) {
    const font = await readProjectFont(file);
    add(font);
    setNotice(`${font.name} is available in this project.`);
  }
  async function download() {
    if (busy || localOnly || fonts.length >= 8) return;
    setBusy(true); setNotice("");
    try {
      const data = await downloadGoogleFont(family);
      await importFont(new File([data], `${googleFonts[family]}.ttf`));
    } catch (error) { setNotice(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }
  return <div className="editor-form">
    <label className="field"><span>Import a font file</span>
      <input type="file" aria-label="Import a font file" accept=".ttf,.otf" disabled={busy || fonts.length >= 8}
        onChange={async (event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!file || busy) return;
          setBusy(true); setNotice("");
          try { await importFont(file); }
          catch (error) { setNotice(error instanceof Error ? error.message : String(error)); }
          finally { setBusy(false); }
        }} /></label>
    {desktop && <div className="field">
      <label>Google Fonts
        <Select aria-label="Font family" value={family} disabled={busy || localOnly} onChange={(value) => setFamily(value as GoogleFont)}>
          {Object.entries(googleFonts).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </Select>
      </label>
      <button type="button" disabled={busy || localOnly || fonts.length >= 8} onClick={() => void download()}>
        Download to this project
      </button>
      {localOnly && <small>Font downloads are disabled in Local-only mode.</small>}
    </div>}
    <p className="minor-copy">Imported fonts travel with the project file.</p>
    {fonts.map((font) => <article className="job" key={font.id}>
      <strong style={{ fontFamily: faceName(font.id) }}>{font.name}</strong>
      {failures.has(font.id) && <small role="status">Font could not be loaded</small>}
      <button type="button" onClick={() => remove(font.id)}>Remove {font.name}</button>
    </article>)}
    {notice && <p role="alert">{notice}</p>}
  </div>;
}
