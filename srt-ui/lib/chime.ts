/** A short two-note chime for new kitchen orders. Browsers only allow sound after a tap, so call unlock() from one. */

type AudioContextCtor = typeof AudioContext;

export function createChime() {
  let context: AudioContext | null = null;

  const ensure = (): AudioContext | null => {
    if (context) return context;
    const Ctor: AudioContextCtor | undefined =
      typeof window === 'undefined' ? undefined
        : window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
    return context;
  };

  const note = (ctx: AudioContext, frequency: number, start: number) => {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.4, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.4);
  };

  return {
    /** Call from a tap or key press. */
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') void ctx.resume();
    },
    play() {
      const ctx = ensure();
      if (!ctx) return;
      if (ctx.state === 'suspended') void ctx.resume();
      const t = ctx.currentTime;
      note(ctx, 880, t);
      note(ctx, 1175, t + 0.18);
    },
  };
}
