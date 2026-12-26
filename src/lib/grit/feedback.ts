// Sound (WebAudio synth) + haptic feedback. No external audio files.
import type { Settings } from "./types";

let ctx: AudioContext | null = null;
function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    try {
      ctx = new (
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      )();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

function tone(
  freq: number,
  durMs: number,
  type: OscillatorType = "sine",
  gain = 0.08,
  delayMs = 0,
) {
  const c = ac();
  if (!c) return;
  const start = c.currentTime + delayMs / 1000;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(gain, start + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, start + durMs / 1000);
  o.connect(g).connect(c.destination);
  o.start(start);
  o.stop(start + durMs / 1000 + 0.02);
}

// iPhone Safari has no navigator.vibrate, but since iOS 18 toggling a native switch
// (<input type="checkbox" switch>) gives a light haptic tick, also when its label is clicked from
// a tap handler. A hidden one stands in for the vibration motor there.
let hiddenSwitch: HTMLLabelElement | null = null;
function switchTick() {
  if (typeof document === "undefined") return;
  if (!hiddenSwitch) {
    const label = document.createElement("label");
    label.setAttribute("aria-hidden", "true");
    label.style.cssText =
      "position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.tabIndex = -1;
    label.appendChild(input);
    document.body.appendChild(label);
    hiddenSwitch = label;
  }
  // Clicking the label moves focus to the switch; hand it back so keyboards stay put.
  const focused = document.activeElement as HTMLElement | null;
  hiddenSwitch.click();
  focused?.focus({ preventScroll: true });
}

function vibrate(pattern: number | number[], settings: Settings) {
  if (!settings.haptics || typeof navigator === "undefined") return;
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
    else switchTick();
  } catch {
    /* ignore */
  }
}

export const feedback = {
  /** A light tick for small changes, like stepping a goal's count. Call from a tap handler. */
  tap(settings: Settings) {
    vibrate(8, settings);
  },
  coinClink(settings: Settings) {
    if (settings.sound) {
      tone(1760, 80, "triangle", 0.06);
      tone(2640, 120, "triangle", 0.04, 30);
    }
    vibrate(10, settings);
  },
  rankUp(settings: Settings) {
    if (settings.sound) {
      tone(523, 140, "triangle", 0.07, 0);
      tone(659, 140, "triangle", 0.07, 120);
      tone(784, 240, "triangle", 0.08, 240);
      tone(1046, 320, "triangle", 0.07, 380);
    }
    vibrate([20, 30, 60], settings);
  },
  trophy(settings: Settings) {
    if (settings.sound) {
      tone(880, 180, "sine", 0.08);
      tone(1320, 240, "sine", 0.06, 90);
      tone(1760, 360, "sine", 0.05, 200);
    }
    vibrate([15, 40, 25], settings);
  },
};
