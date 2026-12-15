import type { PlannedToolCall } from "./ai-plan-response";

export type AiToolOutcome = { tool: string; ok: boolean; output: string; detail?: string };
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

export function summarizeOutcomes(outcomes: readonly AiToolOutcome[], fallback: string): string {
  const results = outcomes.filter((item) => item.ok).map((item) => item.output);
  const errors = outcomes.filter((item) => !item.ok).map((item) => item.output);
  if (!results.length && !errors.length) return fallback;
  return [...results, ...(errors.length ? [`Couldn’t complete: ${errors.join(" ")}`] : [])].join("\n");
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
      if (outcomes.length) return {
        reply: summarizeOutcomes(outcomes, "") + "\nThe provider didn’t return a final answer.",
        source, outcomes,
      };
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
        (item.tool === "assets.generate_audio" || item.tool === "assets.generate_video_code"));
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
      + "\nI stopped before repeating a tool or exceeding the edit limit.",
    source, outcomes, limited: true,
  };
}
