export interface PhotoDraftRecord {
  id: string;
  name: string;
  updatedAt: number;
  width: number;
  height: number;
  cover?: string;
  payload: string;
  kind: "image";
}

const DB_NAME = "cutlane-photo-storage-v1";
const DRAFT_STORE = "photo_drafts";
const AUTOSAVE_STORE = "photo_autosave";
const AUTOSAVE_KEY = "latest";
const FALLBACK_DRAFTS_KEY = "cutlane-photo-drafts-meta-v1";

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DRAFT_STORE)) {
          db.createObjectStore(DRAFT_STORE, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(AUTOSAVE_STORE)) {
          db.createObjectStore(AUTOSAVE_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLargePhotoAutosave(
  name: string,
  payload: string,
): Promise<{ ok: boolean; storage: "idb" | "local" | "none"; reason?: string }> {
  const record = { name, savedAt: Date.now(), payload };
  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(AUTOSAVE_STORE, "readwrite");
        tx.objectStore(AUTOSAVE_STORE).put(record, AUTOSAVE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"));
      });
      return { ok: true, storage: "idb" };
    } catch (err) {
      return {
        ok: false,
        storage: "none",
        reason: err instanceof Error ? err.message : "Storage quota exceeded",
      };
    }
  }
  try {
    if (payload.length > 3_500_000) {
      return {
        ok: false,
        storage: "none",
        reason: "Project exceeds browser localStorage limit (3.5 MB) and IndexedDB is unavailable.",
      };
    }
    localStorage.setItem("cutlane-photo-autosave-v1", JSON.stringify(record));
    return { ok: true, storage: "local" };
  } catch {
    return { ok: false, storage: "none", reason: "Browser storage quota exceeded." };
  }
}

export async function loadLargePhotoAutosave(): Promise<{
  name: string;
  savedAt: number;
  payload: string;
} | null> {
  const db = await openDb();
  if (db) {
    try {
      const rec = await new Promise<{ name: string; savedAt: number; payload: string } | undefined>((resolve) => {
        const tx = db.transaction(AUTOSAVE_STORE, "readonly");
        const req = tx.objectStore(AUTOSAVE_STORE).get(AUTOSAVE_KEY);
        req.onsuccess = () => resolve(req.result as { name: string; savedAt: number; payload: string } | undefined);
        req.onerror = () => resolve(undefined);
      });
      if (rec && typeof rec.payload === "string") return rec;
    } catch {
      // Fall through to localStorage
    }
  }
  try {
    const raw = localStorage.getItem("cutlane-photo-autosave-v1");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { name?: string; savedAt?: number; payload?: string };
    if (typeof parsed.payload === "string") {
      return { name: parsed.name || "Untitled", savedAt: parsed.savedAt || Date.now(), payload: parsed.payload };
    }
  } catch {
    // Ignore parse error
  }
  return null;
}

export async function clearLargePhotoAutosave(): Promise<void> {
  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(AUTOSAVE_STORE, "readwrite");
        tx.objectStore(AUTOSAVE_STORE).delete(AUTOSAVE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Ignore
    }
  }
  try {
    localStorage.removeItem("cutlane-photo-autosave-v1");
  } catch {
    // Ignore
  }
}

export async function savePhotoDraft(draft: Omit<PhotoDraftRecord, "kind">): Promise<boolean> {
  const full: PhotoDraftRecord = { ...draft, kind: "image" };
  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(DRAFT_STORE, "readwrite");
        tx.objectStore(DRAFT_STORE).put(full);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      // Notify listeners (e.g. Home Dashboard)
      window.dispatchEvent(new CustomEvent("cutlane-photo-drafts-changed"));
      return true;
    } catch {
      return false;
    }
  }
  try {
    const existing = JSON.parse(localStorage.getItem(FALLBACK_DRAFTS_KEY) || "[]") as PhotoDraftRecord[];
    const next = [full, ...existing.filter((d) => d.id !== full.id)].slice(0, 12);
    localStorage.setItem(FALLBACK_DRAFTS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("cutlane-photo-drafts-changed"));
    return true;
  } catch {
    return false;
  }
}

export async function listPhotoDrafts(): Promise<PhotoDraftRecord[]> {
  const db = await openDb();
  if (db) {
    try {
      const items = await new Promise<PhotoDraftRecord[]>((resolve) => {
        const tx = db.transaction(DRAFT_STORE, "readonly");
        const req = tx.objectStore(DRAFT_STORE).getAll();
        req.onsuccess = () => resolve((req.result as PhotoDraftRecord[]) || []);
        req.onerror = () => resolve([]);
      });
      return items.sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      return [];
    }
  }
  try {
    const existing = JSON.parse(localStorage.getItem(FALLBACK_DRAFTS_KEY) || "[]") as PhotoDraftRecord[];
    return existing.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function loadPhotoDraft(id: string): Promise<PhotoDraftRecord | null> {
  const db = await openDb();
  if (db) {
    try {
      const rec = await new Promise<PhotoDraftRecord | undefined>((resolve) => {
        const tx = db.transaction(DRAFT_STORE, "readonly");
        const req = tx.objectStore(DRAFT_STORE).get(id);
        req.onsuccess = () => resolve(req.result as PhotoDraftRecord | undefined);
        req.onerror = () => resolve(undefined);
      });
      return rec ?? null;
    } catch {
      return null;
    }
  }
  const all = await listPhotoDrafts();
  return all.find((d) => d.id === id) ?? null;
}

export async function deletePhotoDraft(id: string): Promise<void> {
  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(DRAFT_STORE, "readwrite");
        tx.objectStore(DRAFT_STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      window.dispatchEvent(new CustomEvent("cutlane-photo-drafts-changed"));
      return;
    } catch {
      // Fall through
    }
  }
  try {
    const existing = JSON.parse(localStorage.getItem(FALLBACK_DRAFTS_KEY) || "[]") as PhotoDraftRecord[];
    localStorage.setItem(FALLBACK_DRAFTS_KEY, JSON.stringify(existing.filter((d) => d.id !== id)));
    window.dispatchEvent(new CustomEvent("cutlane-photo-drafts-changed"));
  } catch {
    // Ignore
  }
}
