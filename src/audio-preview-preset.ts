import type { AudioFx } from "./audio-mix";

/** Lightweight Web Audio equivalent of the six native audio-strip presets.
 * Native export remains authoritative for the detailed processing. */
export function connectAudioEffectPreview(context: BaseAudioContext, input: AudioNode, destination: AudioNode,
  preset?: AudioFx["preset"]): AudioNode[] {
  if (!preset) { input.connect(destination); return []; }
  const nodes: AudioNode[] = [];
  let output = input;
  const connect = (node: AudioNode) => { nodes.push(node); output.connect(node); output = node; };
  const eq = (type: BiquadFilterType, hz: number, q: number, gain = 0) => {
    const filter = context.createBiquadFilter();
    filter.type = type; filter.frequency.value = hz; filter.Q.value = q; filter.gain.value = gain;
    connect(filter);
  };
  const compress = (threshold: number, ratio: number) => {
    const node = context.createDynamicsCompressor();
    node.threshold.value = threshold; node.ratio.value = ratio; node.knee.value = 0;
    node.attack.value = .008; node.release.value = .13;
    connect(node);
  };
  const band = (low: number, high: number) => { eq("highpass", low, .707); eq("lowpass", high, .707); };
  switch (preset) {
    case "podcast":
      eq("highpass", 75, .707); eq("peaking", 3100, .9, 3); compress(-18, 3); break;
    case "radio":
      band(280, 4500); eq("peaking", 2400, 1, 4); compress(-22, 5); break;
    case "phone":
      band(330, 3150); break;
    case "cinema":
      eq("peaking", 100, .8, 3); eq("peaking", 3500, .9, 2); break;
    case "hall": {
      const summed = context.createGain();
      summed.gain.value = .90;
      const dry = context.createGain();
      dry.gain.value = .85;
      nodes.push(summed, dry);
      input.connect(dry).connect(summed);
      for (const [seconds, gain] of [[.042, .25], [.089, .18], [.144, .12]]) {
        const delay = context.createDelay(.2);
        const echo = context.createGain();
        delay.delayTime.value = seconds; echo.gain.value = gain;
        nodes.push(delay, echo);
        input.connect(delay).connect(echo).connect(summed);
      }
      output = summed;
      break;
    }
    case "phonefix":
      eq("highpass", 88.5, .707); eq("peaking", 3300, 1, 2.1);
      // Native Repair has spectral denoise and de-essing; gently reduce harsh
      // upper frequencies for the lightweight sample audition.
      eq("highshelf", 6300, .7, -4); compress(-20, 3.1); break;
  }
  output.connect(destination);
  return nodes;
}
