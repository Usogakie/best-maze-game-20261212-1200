// Procedural WebAudio: every chime, clank, and cavern drip is synthesized
// on the spot. No audio files, no network, and silence until the player's
// first gesture wakes the context, as browsers demand.

export function createSoundEngine() {
  return {
    context: null,
    master: null,
    muted: false,
    ambienceStarted: false,
    stepFlip: false,
  };
}

export function wakeSoundEngine(engine) {
  if (engine.context) {
    if (engine.context.state === "suspended") engine.context.resume();
    return;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  engine.context = new AudioCtor();
  engine.master = engine.context.createGain();
  engine.master.gain.value = engine.muted ? 0 : 0.5;
  engine.master.connect(engine.context.destination);
  startCavernAmbience(engine);
}

export function setSoundMuted(engine, muted) {
  engine.muted = muted;
  if (engine.master && engine.context) {
    engine.master.gain.setTargetAtTime(muted ? 0 : 0.5, engine.context.currentTime, 0.03);
  }
}

function tone(engine, frequency, duration, type, volume, slideTo, delay) {
  if (!engine.context || engine.muted) return;
  const start = engine.context.currentTime + (delay || 0);
  const oscillator = engine.context.createOscillator();
  const gain = engine.context.createGain();
  oscillator.type = type || "sine";
  oscillator.frequency.setValueAtTime(frequency, start);
  if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume || 0.16, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(engine.master);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.05);
}

function noiseBurst(engine, duration, volume, filterFrequency) {
  if (!engine.context || engine.muted) return;
  const length = Math.floor(engine.context.sampleRate * duration);
  const buffer = engine.context.createBuffer(1, length, engine.context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = engine.context.createBufferSource();
  source.buffer = buffer;
  const filter = engine.context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = filterFrequency || 900;
  const gain = engine.context.createGain();
  gain.gain.value = volume || 0.2;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(engine.master);
  source.start();
}

// A low stone hum with slow breathing, plus the odd distant drip.
function startCavernAmbience(engine) {
  if (engine.ambienceStarted || !engine.context) return;
  engine.ambienceStarted = true;
  const hum = engine.context.createOscillator();
  const humGain = engine.context.createGain();
  hum.type = "sine";
  hum.frequency.value = 58;
  humGain.gain.value = 0.035;
  const breath = engine.context.createOscillator();
  const breathGain = engine.context.createGain();
  breath.type = "sine";
  breath.frequency.value = 0.07;
  breathGain.gain.value = 0.018;
  breath.connect(breathGain);
  breathGain.connect(humGain.gain);
  hum.connect(humGain);
  humGain.connect(engine.master);
  hum.start();
  breath.start();
  const drip = () => {
    if (!engine.muted) tone(engine, 1180 + Math.random() * 500, 0.22, "sine", 0.035, 420, 0);
    window.setTimeout(drip, 2600 + Math.random() * 5200);
  };
  window.setTimeout(drip, 1800);
}

export function playFootstep(engine) {
  engine.stepFlip = !engine.stepFlip;
  noiseBurst(engine, 0.05, 0.05, engine.stepFlip ? 520 : 430);
}

export function playKeyPickup(engine) {
  tone(engine, 880, 0.14, "triangle", 0.18, null, 0);
  tone(engine, 1318, 0.2, "triangle", 0.16, null, 0.09);
}

export function playGateOpen(engine) {
  noiseBurst(engine, 0.5, 0.16, 300);
  tone(engine, 164, 0.55, "sawtooth", 0.05, 98, 0);
  tone(engine, 659, 0.3, "triangle", 0.12, null, 0.28);
}

export function playGateLocked(engine) {
  tone(engine, 196, 0.16, "square", 0.07, 147, 0);
  noiseBurst(engine, 0.08, 0.1, 700);
}

export function playTrapSprung(engine) {
  noiseBurst(engine, 0.18, 0.24, 2400);
  tone(engine, 740, 0.28, "sawtooth", 0.12, 185, 0);
}

export function playOrbPickup(engine) {
  tone(engine, 1046, 0.16, "sine", 0.16, 1568, 0);
  tone(engine, 1568, 0.24, "sine", 0.12, 2093, 0.1);
}

export function playGemPickup(engine) {
  tone(engine, 1318, 0.12, "triangle", 0.15, null, 0);
  tone(engine, 1760, 0.18, "triangle", 0.13, null, 0.07);
}

export function playGuardianCatch(engine) {
  tone(engine, 392, 0.5, "sawtooth", 0.16, 98, 0);
  noiseBurst(engine, 0.4, 0.2, 500);
}

export function playFlare(engine) {
  noiseBurst(engine, 0.45, 0.14, 3200);
  tone(engine, 523, 0.5, "sine", 0.1, 1046, 0);
}

export function playLevelComplete(engine) {
  const notes = [523, 659, 784, 1046];
  notes.forEach((note, i) => tone(engine, note, 0.42, "triangle", 0.17, null, i * 0.13));
}

export function playGameOver(engine) {
  const notes = [392, 330, 262, 196];
  notes.forEach((note, i) => tone(engine, note, 0.5, "triangle", 0.16, null, i * 0.18));
}

export function playUiClick(engine) {
  tone(engine, 740, 0.07, "triangle", 0.1, null, 0);
}
