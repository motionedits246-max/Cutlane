import type { Clip, Project } from "./model";
import { captionClips, editCaptionText } from "./subtitles";

export type TranslationLanguage = { code: string; name: string; targets: string[] };
export type TranslatedCaption = { id: string; original: string; text: string };

export function translationCaptions(project: Project, selected: ReadonlySet<string>) {
  const captions = captionClips(project);
  const usingSelection = captions.some(({ id }) => selected.has(id));
  const unlocked = new Set(project.tracks.filter(({ locked }) => !locked).map(({ id }) => id));
  return captions.filter(({ id, trackId }) => unlocked.has(trackId) && (!usingSelection || selected.has(id)));
}

export async function translateCaptions(captions: readonly Clip[], stacked: boolean,
    request: (text: string[]) => Promise<string[]>, progress: (count: number) => void, signal: AbortSignal) {
  const translations: TranslatedCaption[] = [];
  for (let start = 0; start < captions.length; start += 24) {
    signal.throwIfAborted();
    const batch = captions.slice(start, start + 24);
    const original = batch.map(({ text }) => text!);
    const translated = await request(original);
    signal.throwIfAborted();
    if (translated.length !== batch.length || translated.some((text) => typeof text !== "string" || !text.trim()))
      throw new Error("LibreTranslate did not return every caption.");
    for (const [index, clip] of batch.entries()) {
      const localText = translated[index].trim().replace(/([।॥])\.(?=\s|$)/gu, "$1");
      const text = stacked ? original[index].trim() + "\n" + localText : localText;
      if (text.length > 1000) throw new Error("A translated caption exceeds 1,000 characters. Split the cue and try again.");
      translations.push({ id: clip.id, original: original[index], text });
    }
    progress(translations.length);
  }
  return translations;
}

export function applyCaptionTranslations(project: Project, translations: readonly TranslatedCaption[]) {
  const unlocked = new Set(project.tracks.filter(({ locked }) => !locked).map(({ id }) => id));
  const current = new Map(captionClips(project).map((clip) => [clip.id, clip]));
  if (translations.some(({ id, original }) => {
    const clip = current.get(id);
    return !clip || !unlocked.has(clip.trackId) || clip.text !== original;
  })) return project;
  const translated = new Map(translations.map(({ id, text }) => [id, text]));
  const clips = project.clips.map((clip) => {
    const text = translated.get(clip.id);
    return text === undefined ? clip : editCaptionText(clip, text);
  });
  return clips.some((clip, index) => clip !== project.clips[index]) ? { ...project, clips } : project;
}
