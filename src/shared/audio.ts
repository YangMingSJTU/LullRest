let audioCtx: AudioContext | null = null;
let suspendTimer: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

/**
 * Plays a gentle, warm Tibetan-bowl / soft wind-chime tone via Web Audio API.
 * Zero bundled audio assets, soft attack to never startle closed eyes, and suspends
 * the AudioContext cleanly after playback completes.
 */
export function playRestEndChime(volume = 0.55): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (suspendTimer !== null) {
    window.clearTimeout(suspendTimer);
    suspendTimer = null;
  }

  const now = ctx.currentTime;
  const master = ctx.createGain();
  const clamped = Math.max(0.02, Math.min(1, volume)) * 0.22;
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(clamped, now + 0.045);
  master.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);
  master.connect(ctx.destination);

  const partials: Array<{ freq: number; gain: number; delay: number; decay: number }> = [
    { freq: 523.25, gain: 0.55, delay: 0.0, decay: 1.55 },
    { freq: 783.99, gain: 0.32, delay: 0.12, decay: 1.65 },
    { freq: 1318.51, gain: 0.12, delay: 0.22, decay: 1.35 },
  ];

  for (const p of partials) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(p.freq, now + p.delay);

    g.gain.setValueAtTime(0.0001, now + p.delay);
    g.gain.linearRampToValueAtTime(p.gain, now + p.delay + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + p.delay + p.decay);

    osc.connect(g);
    g.connect(master);

    osc.start(now + p.delay);
    osc.stop(now + p.delay + p.decay + 0.05);
  }

  suspendTimer = window.setTimeout(() => {
    suspendTimer = null;
    if (audioCtx && audioCtx.state === "running") {
      void audioCtx.suspend();
    }
  }, 2200);
}
