import { parseSubtitles } from "./subtitles";

self.onmessage = (event: MessageEvent<string>) => {
  try {
    self.postMessage({ captions: parseSubtitles(event.data) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
