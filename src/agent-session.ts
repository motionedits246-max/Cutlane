import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { desktop } from "./desktop";
import { dispatchLive, type LiveEditor } from "../scripts/agent/live.mjs";

type Request = { id: string; tool: string; args: Record<string, unknown>; expires: number };

export function useAgentSession(editor: LiveEditor) {
  const latest = useRef(editor);
  useEffect(() => { latest.current = editor; });
  useEffect(() => {
    if (!desktop) return;
    let stopped = false;
    let timer: number;
    async function poll() {
      const request = await invoke<Request | null>("agent_receive");
      if (stopped) return;
      if (request && Date.now() <= request.expires) {
        let reply;
        try {
          const result = await dispatchLive(latest.current, request.tool, request.args);
          reply = { ok: true, result: result ?? {} };
        } catch (error) {
          reply = { ok: false, error: error instanceof Error ? error.message : String(error) };
        }
        await invoke("agent_reply", { id: request.id, reply });
      }
      if (!stopped) timer = window.setTimeout(() => void poll().catch(report), 120);
    }
    function report(error: unknown) {
      if (!stopped) console.error("Cutlane agent session stopped", error);
    }
    void invoke<string | null>("agent_session").then(path => {
      if (path === null || stopped) return;
      if (path) latest.current.open(path);
      timer = window.setTimeout(() => void poll().catch(report), 200);
    }).catch(report);
    return () => { stopped = true; window.clearTimeout(timer); };
  }, []);
}
