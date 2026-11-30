/** Short in-app chime for estimate notifications. */
export function playNotificationSound() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const tones = [880, 1174];
    tones.forEach((frequency, index) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02 + index * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22 + index * 0.1);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(now + index * 0.08);
      oscillator.stop(now + 0.28 + index * 0.1);
    });
    window.setTimeout(() => void ctx.close(), 800);
  } catch {
    // Ignore autoplay / AudioContext restrictions.
  }
}
