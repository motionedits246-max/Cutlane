import type { CaptionWord } from "./model";

const storageKey = "cutlane.speech-preferences";
const fold = (value: string) => value.normalize("NFC").toLowerCase();
const token = /^[\p{L}\p{N}\p{M}][\p{L}\p{N}\p{M}'’.-]*$/u;

export function readSpeechPreferences(defaultLanguage = ""): { dictionary: string; language: string } {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    return { dictionary: typeof value.dictionary === "string" ? value.dictionary : "",
      language: typeof value.language === "string" ? value.language : defaultLanguage };
  } catch { return { dictionary: "", language: defaultLanguage }; }
}

export function parseCaptionDictionary(value: string) {
  if (value.length > 8000) throw new Error("The caption dictionary can contain up to 8,000 characters.");
  const terms = new Map<string, string>();
  for (const [index, line] of value.split(/\r?\n/u).entries()) {
    if (!line.trim()) continue;
    const [before, after, extra] = line.split("=>").map((part) => part.trim().replace(/\s+/gu, " "));
    const valid = (term?: string) => term && term.length <= 100 && term.split(" ").every((part) => token.test(part));
    if (extra !== undefined || !valid(before) || !valid(after))
      throw new Error(`Line ${index + 1} needs a recognized term and a correction, separated by =>.`);
    if (before.split(" ").length !== after.split(" ").length)
      throw new Error(`Keep the same number of words on both sides of line ${index + 1} to preserve word timing.`);
    const key = fold(before);
    if (terms.has(key)) throw new Error(`The recognized term on line ${index + 1} already has a correction.`);
    terms.set(key, after);
  }
  return terms;
}

export function saveSpeechPreferences(dictionary: string, language: string) {
  parseCaptionDictionary(dictionary);
  localStorage.setItem(storageKey, JSON.stringify({ dictionary, language }));
}

function corrector(source: string) {
  const terms = parseCaptionDictionary(source);
  if (!terms.size) return (text: string) => text;
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
  const options = [...terms.keys()].sort((a, b) => b.length - a.length).map(escape).join("|");
  const match = new RegExp(`(^|[^\\p{L}\\p{N}\\p{M}])(${options})(?=$|[^\\p{L}\\p{N}\\p{M}])`, "giu");
  return (text: string) => text.normalize("NFC").replace(match, (original, prefix: string, term: string) => {
    const replacement = terms.get(fold(term.replace(/\s+/gu, " ")));
    return replacement === undefined ? original : prefix + replacement;
  });
}

export function captionCorrections(dictionary: string) {
  let correct: (text: string) => string;
  try { correct = corrector(dictionary); } catch { correct = (text) => text; }
  const words = (items: CaptionWord[]) => {
    if (items.some(({ text }) => /\s/u.test(text))) return items;
    const before = items.map(({ text }) => text).join(" ");
    const after = correct(before);
    if (after === before) return items;
    const terms = after.split(" ");
    return terms.length === items.length ? items.map((word, index) => ({ ...word, text: terms[index] })) : items;
  };
  return { text: correct, words };
}
