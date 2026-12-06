// Starfall Atlas: sound. One job: tiny synthesized blips through WebAudio —
// no audio files, nothing loaded over the network. Silent until the player
// interacts (browsers block audio before a gesture).

let ctx = null;
let muted = false;

function audio() {
  if (ctx === null) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function blip(freq, dur, type, gain) {
  if (muted) return;
  const ac = audio();
  if (ac === null) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, ac.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  osc.connect(amp);
  amp.connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

/** A soft click for selecting things. */
export function clickSound() {
  blip(660, 0.07, 'sine', 0.08);
}

/** A rising two-note chime for a discovery. */
export function discoverySound() {
  blip(523, 0.16, 'triangle', 0.12);
  setTimeout(() => blip(784, 0.24, 'triangle', 0.12), 110);
}

/** A low burn rumble for engaging a course. */
export function engageSound() {
  blip(140, 0.5, 'sawtooth', 0.06);
  setTimeout(() => blip(220, 0.4, 'sawtooth', 0.05), 140);
}

/** A dull thud for a failed action. */
export function errorSound() {
  blip(110, 0.18, 'square', 0.06);
}

/** Toggle sound on and off. */
export function toggleMute() {
  muted = !muted;
  return muted;
}
