const storageKey = "cutlane.ai-chat-history-v1";

export type SavedAiMessage = {
  id: string;
  prompt: string;
  reply: string;
  source: string;
  createdAt: number;
};
type ChatLog = { key: string; updatedAt: number; messages: SavedAiMessage[] };

function readLogs(storage: Storage): ChatLog[] {
  try {
    const data: unknown = JSON.parse(storage.getItem(storageKey) ?? "[]");
    return Array.isArray(data) ? data.filter((log) => log && typeof log.key === "string" &&
      typeof log.updatedAt === "number" && Array.isArray(log.messages)).slice(0, 12) : [];
  } catch { return []; }
}
function stripMessage(turn: SavedAiMessage): SavedAiMessage | null {
  if (!turn || typeof turn.id !== "string" || typeof turn.prompt !== "string" ||
    typeof turn.reply !== "string" || typeof turn.source !== "string" || typeof turn.createdAt !== "number" ||
    !turn.reply.trim()) return null;
  return {
    id: turn.id.slice(0, 100),
    prompt: turn.prompt.slice(0, 1800),
    reply: turn.reply.slice(0, 1600),
    source: turn.source.slice(0, 100),
    createdAt: turn.createdAt,
  };
}

// Saved projects and draft slots are separate: their histories cannot leak into another project.
export function readAiChat(storage: Storage, key: string): SavedAiMessage[] {
  return (readLogs(storage).find((log) => log.key === key)?.messages ?? [])
    .slice(-24).map(stripMessage).filter((turn) => turn !== null);
}

export function writeAiChat(storage: Storage, key: string, turns: readonly SavedAiMessage[]) {
  try {
    const rest = readLogs(storage).filter((log) => log.key !== key);
    const messages = turns.slice(-24).map(stripMessage).filter((turn) => turn !== null);
    const log = { key, updatedAt: Date.now(), messages };
    storage.setItem(storageKey, JSON.stringify((messages.length ? [log, ...rest] : rest).slice(0, 12)));
  } catch { /* Chat still works when storage is disabled or full. */ }
}
