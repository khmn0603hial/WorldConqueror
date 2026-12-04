/** Synthesized local UI sound; no downloads, autoplay or continuous audio. */
let context: AudioContext | null = null;
export function constructionClick() {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    const time = context.currentTime;
    const oscillator = context.createOscillator(),
      volume = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(680, time);
    oscillator.frequency.exponentialRampToValueAtTime(220, time + 0.07);
    volume.gain.setValueAtTime(0.065, time);
    volume.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
    oscillator.connect(volume);
    volume.connect(context.destination);
    oscillator.start(time);
    oscillator.stop(time + 0.1);
    oscillator.onended = () => {
      oscillator.disconnect();
      volume.disconnect();
    };
  } catch {
    /* Audio availability never blocks construction. */
  }
}
