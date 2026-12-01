import { clamp } from "./model.js";

// Finish a visible wave even after entering approach, stopping or taking station.
// Only an underway wave can cause a gameplay impact; presentation never applies it.
export function advanceSwell(helm, sea, underway, dt) {
  const active = helm.swellPhase >= 0;
  if (!active && (!underway || sea.level < 3)) {
    helm.swellClock = 30.9;
    return { started: false, hit: false };
  }
  helm.swellClock += dt;
  const phase = helm.swellClock % 31;
  const started = !active && phase < 12;
  if (started) {
    helm.swellHit = false;
    helm.swellHeight = sea.crest;
  }
  if (phase >= 12) {
    helm.swellPhase = -1;
    helm.crest = 0;
    return { started: false, hit: false };
  }
  helm.swellPhase = phase;
  helm.crest =
    helm.swellHeight * Math.min(1, phase) * clamp((12 - phase) / 2, 0, 1);
  const crossed = phase >= 8 && !helm.swellHit;
  if (crossed) helm.swellHit = true;
  return { started, hit: crossed && underway };
}
