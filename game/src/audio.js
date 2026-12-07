// Procedural sound for Nusantara Strike: every noise is synthesized with
// WebAudio at runtime — kicks, whistles, post clangs and a crowd that
// swells when the ball crosses the line. No audio files, no network.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let crowdGain = null;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      startCrowdBed();
      return true;
    } catch {
      return false;
    }
  }

  function noiseBuffer(seconds) {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function startCrowdBed() {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(3);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 600;
    filter.Q.value = 0.4;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.015;
    src.connect(filter).connect(crowdGain).connect(master);
    src.start();
  }

  function kick(power) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 + power * 60, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    gain.gain.setValueAtTime(0.5 * power, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain).connect(master);
    osc.start(t); osc.stop(t + 0.15);
  }

  function whistle(long) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const dur = long ? 0.7 : 0.22;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 2350;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 38;
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain).connect(osc.frequency);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.setValueAtTime(0.08, t + dur - 0.05);
    gain.gain.linearRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(master);
    osc.start(t); lfo.start(t);
    osc.stop(t + dur); lfo.stop(t + dur);
  }

  function cheer(big) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(big ? 2.4 : 1.1);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(700, t);
    filter.frequency.linearRampToValueAtTime(1100, t + 0.3);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(big ? 0.5 : 0.22, t + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (big ? 2.3 : 1.0));
    src.connect(filter).connect(gain).connect(master);
    src.start(t);
  }

  function post() {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    for (const f of [1244, 1865, 2489]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain).connect(master);
      osc.start(t); osc.stop(t + 0.5);
    }
  }

  function click() {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain).connect(master);
    osc.start(t); osc.stop(t + 0.08);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    setCrowd(level) {
      if (crowdGain && ctx) crowdGain.gain.setTargetAtTime(0.012 + level * 0.05, ctx.currentTime, 0.4);
    },
    play(event) {
      if (muted) return;
      switch (event.type) {
        case 'kick': kick(event.power ?? 0.5); break;
        case 'whistle': whistle(event.long); break;
        case 'goal': cheer(true); break;
        case 'save': cheer(false); break;
        case 'miss': cheer(false); break;
        case 'post': post(); break;
        case 'tackle': kick(0.3); break;
        case 'click': click(); break;
        default: break;
      }
    },
  };
}
