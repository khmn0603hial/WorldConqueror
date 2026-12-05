let context: AudioContext | null = null;

function playTone(start: number, end: number, duration: number, level: number, delay = 0) {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    const time = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(start, time);
    oscillator.frequency.exponentialRampToValueAtTime(end, time + duration * 0.8);
    volume.gain.setValueAtTime(level, time);
    volume.gain.exponentialRampToValueAtTime(0.001, time + duration);
    oscillator.connect(volume);
    volume.connect(context.destination);
    oscillator.onended = () => {
      oscillator.disconnect();
      volume.disconnect();
    };
    oscillator.start(time);
    oscillator.stop(time + duration);
  } catch {
    // Audio is optional.
  }
}

export function constructionClick() {
  playTone(155, 54, 0.09, 0.085);
}

export function researchStarted() {
  playTone(420, 390, 0.13, 0.045, 0.07);
  playTone(625, 590, 0.21, 0.05, 0.17);
}
