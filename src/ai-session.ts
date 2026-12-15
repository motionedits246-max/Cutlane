import type { PlannedToolCall } from "./ai-plan-response";
import type { AiVisionFrame } from "./ai-vision";

export type AiToolOutcome = { tool: string; ok: boolean; output: string; detail?: string; visionFrame?: AiVisionFrame };
type Round = { calls: PlannedToolCall[]; summary: string; source: string };

export function isTimelineClipCountQuestion(prompt: string): boolean {
  const text = prompt.trim().toLowerCase().replace(/[.?!]+$/, "");
  return /^(?:please\s+)?(?:(?:tell me\s+)?how many clips(?: (?:are(?: there)?|do (?:we|i) have|have i got))?(?: (?:on|in) (?:my|the|this|current) timeline)?|(?:what(?:'s| is) (?:the|my) )?(?:timeline clip count|(?:total )?number of clips)(?: (?:on|in) (?:my|the|this|current) timeline)?)$/.test(text);
}

export const describeTimelineClipCount = (count: number) =>
  `There ${count === 1 ? "is 1 clip" : `are ${count} clips`} on the timeline.`;

function identity(call: PlannedToolCall) {
  return `${call.tool}:${JSON.stringify(Object.fromEntries(Object.entries(call.args).sort(([a], [b]) => a.localeCompare(b))))}`;
}

function markdownToolText(value: string): string {
  // Never interpret filenames, labels, or error messages as formatting.
  return value.replace(/\s+/g, " ").trim().replace(/[\\`*_[\]<>~&|]/g, "\\$&");
}

function summarizeSuccessfulTool(item: AiToolOutcome): string {
  if (item.tool === "assets.generate_video_code" || item.tool === "assets.generate_audio") {
    const match = / → Imported "(.+)" to Media Library( and placed it on the timeline)?\.$/.exec(item.output);
    if (match) {
      const kind = item.tool === "assets.generate_video_code" ? "video" : "audio";
      return `Created ${kind} “${match[1]}” and added it to ${match[2] ? "Media and the timeline" : "Media"}.`;
    }
  }
  if (item.tool === "timeline.list_keyframes") {
    try {
      const list = JSON.parse(item.output) as { count?: number };
      if (typeof list.count === "number") return `Found ${list.count} keyframe${list.count === 1 ? "" : "s"} on the clip.`;
    } catch {
      // Keep the original tool message if the data is unavailable.
    }
  }
  if (item.tool === "assets.generate_image_ai" || item.tool === "timeline.add_image_clip") {
    return item.output.replace(/ \((?:asset|clip) ID: [a-z0-9_-]+\)\.?$/i, "");
  }
  return item.output;
}

export function summarizeOutcomes(outcomes: readonly AiToolOutcome[], fallback: string): string {
  const results = outcomes.filter((item) => item.ok && item.tool !== "project.inspect_frame").map((item) => markdownToolText(summarizeSuccessfulTool(item)));
  const errors = outcomes.filter((item) => !item.ok).map((item) => markdownToolText(item.output));
  if (!results.length && !errors.length) return fallback;
  if (results.length === 1 && !errors.length) return results[0];
  if (!results.length && errors.length === 1) return `**Couldn’t complete:** ${errors[0]}`;
  const section = (title: string, items: string[]) => `**${title}**\n\n${items.map((item) => `- ${item}`).join("\n")}`;
  return [
    results.length && section("Completed", results),
    errors.length && section("Couldn’t complete", errors),
  ].filter(Boolean).join("\n\n");
}

/** Refresh project state between rounds; edits within a batch stay ordered. */
export async function runAiSession(options: {
  signal: AbortSignal;
  assertCurrent: () => void;
  plan: (outcomes: readonly AiToolOutcome[]) => Promise<Round>;
  execute: (call: PlannedToolCall) => Promise<AiToolOutcome>;
  onRound?: (source: string) => void;
}): Promise<{ reply: string; source: string; outcomes: AiToolOutcome[]; limited?: boolean }> {
  const outcomes: AiToolOutcome[] = [];
  const previouslyRun = new Set<string>();
  let source = "";
  function check() {
    if (options.signal.aborted) throw new DOMException("Request cancelled.", "AbortError");
    options.assertCurrent();
  }
  for (let round = 0; round < 5; round++) {
    check();
    let plan: Round;
    try {
      plan = await options.plan(outcomes);
    } catch (error) {
      check();
      if (outcomes.length) {
        const reply = summarizeOutcomes(outcomes, "");
        const framePrepared = outcomes.some((item) => item.ok && item.tool === "project.inspect_frame");
        const note = framePrepared
          ? "A timeline frame was prepared, but the model didn’t return a visual analysis."
          : "The model stopped before sending its final reply. The results above are verified.";
        return { reply: [reply, `*${note}*`].filter(Boolean).join("\n\n"), source, outcomes };
      }
      throw error;
    }
    check();
    source = plan.source;
    options.onRound?.(source);
    if (!plan.calls.length) {
      // A failure with no later successful attempt must never be presented as a success.
      const lastStatus = new Map(outcomes.map((item) => [item.tool, item.ok]));
      if ([...lastStatus.values()].some((ok) => !ok)) {
        return { reply: summarizeOutcomes(outcomes, plan.summary), source, outcomes };
      }
      const proposal = [...outcomes].reverse().find((item) => item.tool === "settings.offer_cli_profile" && item.ok);
      const media = outcomes.filter((item) => item.ok &&
        (item.tool === "assets.generate_audio" || item.tool === "assets.generate_video_code" || item.tool === "assets.generate_image_ai"));
      // A rendered and attached file is authoritative, even if the provider describes it inaccurately.
      const deliveredMedia = media.length && media.length === outcomes.length
        ? summarizeOutcomes(media, plan.summary) : undefined;
      return { reply: proposal?.output ?? deliveredMedia ?? plan.summary, source, outcomes };
    }
    const calls = plan.calls.filter((call) => !previouslyRun.has(identity(call)));
    if (!calls.length || outcomes.length + calls.length > 24) break;
    for (const call of calls) {
      check();
      const result = await options.execute(call);
      check();
      outcomes.push(result);
      if (!result.ok) break; // let the model inspect the failure before running dependent edits
      previouslyRun.add(identity(call));
    }
    if (source === "Offline Planner") return { reply: summarizeOutcomes(outcomes, plan.summary), source, outcomes };
  }
  return {
    reply: summarizeOutcomes(outcomes, "No further edits were applied.")
      + "\n\n*Stopped before repeating an edit or exceeding the edit limit.*",
    source, outcomes, limited: true,
  };
}
