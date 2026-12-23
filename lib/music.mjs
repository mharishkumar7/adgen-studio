import { TEMPLATES } from "./templates.mjs";

export function composeMusic(context, destination, template, duration) {
  const type = TEMPLATES.find(t => t.id === template)?.music || "pulse";
  const settings = {
    pulse: { bpm: 120, notes: [220, 261.63, 329.63, 392], wave: "triangle" },
    solar: { bpm: 108, notes: [196, 246.94, 293.66, 392], wave: "sine" },
    tidal: { bpm: 96, notes: [174.61, 220, 261.63, 329.63], wave: "sine" },
  }[type];
  const master = context.createGain();
  master.gain.value = .18;
  master.connect(destination);
  const start = context.currentTime + .06;
  const beat = 60 / settings.bpm;
  function tone(freq, at, length, volume, wave) {
    const osc = context.createOscillator(), gain = context.createGain();
    osc.type = wave; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + .025);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    osc.connect(gain); gain.connect(master); osc.start(at); osc.stop(at + length + .02);
  }
  for (let n = 0; n * beat < duration; n++) {
    const at = start + n * beat;
    tone(settings.notes[[0, 2, 1, 3, 2, 1, 3, 2][n % 8]], at, beat * .8, .28, settings.wave);
    if (n % 2 === 0) tone(settings.notes[Math.floor(n / 4) % 4] / 2, at, beat * 1.5, .32, "sine");
    if (n % 4 === 0) tone(70, at, .18, .45, "sine");
  }
  return () => { master.gain.cancelScheduledValues(context.currentTime); master.gain.setTargetAtTime(0, context.currentTime, .025); };
}
