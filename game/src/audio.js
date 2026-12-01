// Procedural sound only: every effect is synthesised with WebAudio, no
// audio files. A low wind loop runs under play (filtered noise, louder in a
// storm); chops, pickups, eating, building, howls and hurt are short blips.

export function createAudio() {
  let context = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return context;
    }
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    // Wind: looping white noise through a low-pass filter.
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    windFilter = context.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 420;
    windGain = context.createGain();
    windGain.gain.value = 0.0;
    source.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(context.destination);
    source.start();
    return context;
  }

  /** Wind loudness 0..1, called every frame from the storm level. */
  function setWind(level) {
    if (!context || muted) return;
    const target = 0.02 + level * 0.11;
    windGain.gain.setTargetAtTime(target, context.currentTime, 0.4);
    windFilter.frequency.setTargetAtTime(320 + level * 700, context.currentTime, 0.4);
  }

  function tone(freq, seconds, type, volume, slideTo) {
    if (!context || muted) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function noiseBurst(seconds, volume, filterFreq) {
    if (!context || muted) return;
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    source.start(now);
  }

  return {
    unlock() { ensure(); },
    setWind,
    chop() { noiseBurst(0.09, 0.5, 900); tone(140, 0.08, 'triangle', 0.25, 70); },
    pickup() { tone(660, 0.09, 'sine', 0.3, 990); },
    eat() { tone(320, 0.12, 'sine', 0.3, 240); tone(520, 0.1, 'sine', 0.2, 700); },
    build() { noiseBurst(0.16, 0.45, 1400); tone(220, 0.14, 'square', 0.12, 330); },
    deny() { tone(160, 0.16, 'square', 0.18, 110); },
    hurt() { tone(220, 0.22, 'sawtooth', 0.25, 90); },
    wolfDie() { tone(300, 0.3, 'sawtooth', 0.2, 60); },
    howl() { tone(520, 0.9, 'sine', 0.12, 780); tone(780, 0.7, 'sine', 0.06, 1040); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.25), i * 130)); },
    lose() { tone(330, 0.8, 'triangle', 0.25, 110); },
    toggleMute() {
      muted = !muted;
      if (context && windGain) windGain.gain.value = muted ? 0 : 0.03;
      return muted;
    },
    isMuted() { return muted; },
  };
}
