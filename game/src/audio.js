// audio.js — every sound in Sunday League: Rooftop Cup, synthesised live.
// One clear job: make all the game's sounds with WebAudio oscillators and
// filtered noise — referee whistles, boot kicks, the crowd's murmur and its
// roar on a goal, and a goal horn. No audio files, no network, nothing
// recorded. Sound starts only after the first user gesture, as browsers ask.

const AudioSys = (function buildAudio() {
  let ctx = null;
  let crowdGain = null;
  let crowdSource = null;
  let started = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      startCrowdBed();
      started = true;
    } catch (e) {
      ctx = null;
    }
  }

  // The crowd's bed: looped filtered noise, quiet at rest, louder as the
  // match excites — the volume follows Match.state.crowdExcite every frame.
  function startCrowdBed() {
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    crowdSource = ctx.createBufferSource();
    crowdSource.buffer = buffer;
    crowdSource.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.6;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.015;
    crowdSource.connect(filter);
    filter.connect(crowdGain);
    crowdGain.connect(ctx.destination);
    crowdSource.start();
  }

  function updateCrowdBed() {
    if (!ctx || !crowdGain) return;
    const excite = Match.state.crowdExcite;
    const target = 0.015 + excite * 0.09;
    crowdGain.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
  }

  // A tone with an attack/decay envelope: the building block for whistles.
  function tone(freq, dur, type, vol, when) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    gain.gain.setValueAtTime(vol, t0 + dur * 0.6);
    gain.gain.linearRampToValueAtTime(0, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // Referee whistle. blows: 1 kickoff, 2 half-time, 3 full-time.
  // short: a soft single peep for restarts.
  function whistle(blows, short) {
    if (!ctx) return;
    const dur = short ? 0.16 : 0.42;
    const vol = short ? 0.1 : 0.22;
    for (let i = 0; i < blows; i++) {
      tone(2350, dur, 'square', vol * 0.5, i * 0.55);
      tone(2480, dur, 'square', vol * 0.5, i * 0.55);
    }
  }

  // A boot on the ball: a low thump whose weight follows the kick's power.
  function kick(power) {
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 + power * 60, t0);
    osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.1);
    gain.gain.setValueAtTime(0.25 + power * 0.3, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.14);
  }

  // The goal moment: crowd swell plus a three-note horn.
  function goalCheer() {
    if (!ctx) return;
    if (crowdGain) {
      crowdGain.gain.setTargetAtTime(0.22, ctx.currentTime, 0.08);
      crowdGain.gain.setTargetAtTime(0.05, ctx.currentTime + 1.4, 1.2);
    }
    tone(392, 0.5, 'sawtooth', 0.08, 0);
    tone(523, 0.5, 'sawtooth', 0.08, 0.12);
    tone(659, 0.8, 'sawtooth', 0.1, 0.24);
  }

  return {
    ensure, updateCrowdBed, whistle, kick, goalCheer,
    get started() { return started; },
  };
})();
