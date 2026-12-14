/* Pixel Blade: Echo — synthesized audio (no external assets). */
window.PBE_AUDIO = (function () {
  'use strict';
  let ctx = null;
  let master = null;
  let volume = 0.7;
  let noiseBuf = null;
  let ambient = null;

  const AC = window.AudioContext || window.webkitAudioContext;

  function init() {
    if (ctx || !AC) return;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = volume * 0.85;
      master.connect(ctx.destination);
      noiseBuf = makeNoise(1.2);
    } catch (e) {
      ctx = null;
    }
  }

  function makeNoise(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buf;
  }

  function now() {
    return ctx.currentTime;
  }

  function tone(o) {
    if (!ctx) return;
    const t0 = now() + (o.delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + o.dur);
    const peak = o.gain == null ? 0.08 : o.gain;
    const atk = o.attack == null ? 0.005 : o.attack;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.03);
  }

  function noise(o) {
    if (!ctx || !noiseBuf) return;
    const t0 = now() + (o.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const flt = ctx.createBiquadFilter();
    flt.type = o.filter || 'highpass';
    flt.frequency.setValueAtTime(o.freq || 800, t0);
    if (o.to) flt.frequency.exponentialRampToValueAtTime(Math.max(40, o.to), t0 + o.dur);
    flt.Q.value = o.q || 0.7;
    const g = ctx.createGain();
    const peak = o.gain == null ? 0.1 : o.gain;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + (o.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + o.dur + 0.05);
  }

  const sfx = {
    ui() {
      tone({ freq: 760, to: 620, dur: 0.06, type: 'square', gain: 0.035 });
    },
    open() {
      tone({ freq: 420, to: 720, dur: 0.12, type: 'triangle', gain: 0.05 });
      tone({ freq: 840, dur: 0.1, type: 'sine', gain: 0.025, delay: 0.04 });
    },
    back() {
      tone({ freq: 500, to: 340, dur: 0.1, type: 'triangle', gain: 0.04 });
    },
    slash() {
      noise({ dur: 0.14, gain: 0.16, filter: 'highpass', freq: 1500, to: 420 });
      tone({ freq: 320, to: 90, dur: 0.13, type: 'sawtooth', gain: 0.05 });
    },
    hit() {
      noise({ dur: 0.16, gain: 0.14, filter: 'lowpass', freq: 900, to: 180 });
      tone({ freq: 120, to: 52, dur: 0.18, type: 'square', gain: 0.08 });
    },
    crit() {
      noise({ dur: 0.2, gain: 0.17, filter: 'bandpass', freq: 1800, q: 0.6 });
      tone({ freq: 180, to: 60, dur: 0.2, type: 'square', gain: 0.1 });
      tone({ freq: 1180, to: 1560, dur: 0.12, type: 'triangle', gain: 0.05, delay: 0.01 });
    },
    break() {
      noise({ dur: 0.42, gain: 0.16, filter: 'highpass', freq: 2200, to: 300 });
      tone({ freq: 240, to: 48, dur: 0.36, type: 'sawtooth', gain: 0.08 });
      tone({ freq: 1760, to: 660, dur: 0.3, type: 'triangle', gain: 0.05 });
      tone({ freq: 2093, dur: 0.22, type: 'sine', gain: 0.04, delay: 0.03 });
    },
    magic() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ freq: f, dur: 0.34, type: 'sine', gain: 0.045, delay: i * 0.055 }));
      noise({ dur: 0.5, gain: 0.03, filter: 'highpass', freq: 3200, to: 6000 });
    },
    heal() {
      [392, 523, 659].forEach((f, i) => tone({ freq: f, dur: 0.35, type: 'sine', gain: 0.05, delay: i * 0.07 }));
    },
    shield() {
      tone({ freq: 300, to: 620, dur: 0.12, type: 'square', gain: 0.04 });
      tone({ freq: 1240, to: 940, dur: 0.22, type: 'triangle', gain: 0.035, delay: 0.02 });
    },
    hurt() {
      noise({ dur: 0.22, gain: 0.13, filter: 'lowpass', freq: 600, to: 120 });
      tone({ freq: 140, to: 55, dur: 0.26, type: 'sawtooth', gain: 0.08 });
    },
    dodge() {
      noise({ dur: 0.18, gain: 0.08, filter: 'bandpass', freq: 900, to: 2400, q: 1.4 });
    },
    fail() {
      tone({ freq: 260, to: 48, dur: 0.5, type: 'sawtooth', gain: 0.07 });
      noise({ dur: 0.3, gain: 0.05, filter: 'lowpass', freq: 800, to: 120 });
    },
    victory() {
      [392, 523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.42, type: 'triangle', gain: 0.055, delay: i * 0.1 }));
    },
    defeat() {
      [220, 174, 146, 110].forEach((f, i) => tone({ freq: f, dur: 0.7, type: 'sine', gain: 0.07, delay: i * 0.16 }));
    },
    coin() {
      tone({ freq: 1046, dur: 0.08, type: 'square', gain: 0.03 });
      tone({ freq: 1568, dur: 0.12, type: 'square', gain: 0.025, delay: 0.06 });
    },
    level() {
      [523, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.05, delay: i * 0.08 }));
    },
    enemyAttack() {
      noise({ dur: 0.18, gain: 0.1, filter: 'bandpass', freq: 500, to: 1400, q: 0.8 });
      tone({ freq: 90, to: 50, dur: 0.18, type: 'sine', gain: 0.06 });
    },
    curse() {
      tone({ freq: 300, to: 140, dur: 0.5, type: 'sawtooth', gain: 0.04 });
      tone({ freq: 310, to: 150, dur: 0.5, type: 'sine', gain: 0.03 });
    },
  };

  function play(name) {
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    const fn = sfx[name];
    if (fn) {
      try {
        fn();
      } catch (e) {
        /* audio is cosmetic */
      }
    }
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    if (master) master.gain.value = volume * 0.85;
  }

  function startAmbient() {
    if (!ctx || ambient) return;
    try {
      const g = ctx.createGain();
      g.gain.value = 0.0;
      g.connect(master);
      g.gain.linearRampToValueAtTime(0.05 * volume, ctx.currentTime + 2.5);
      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 55;
      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = 82.5;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 220;
      const ng = ctx.createGain();
      ng.gain.value = 0.3;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      src.connect(lp);
      lp.connect(ng);
      ng.connect(g);
      osc1.connect(g);
      osc2.connect(g);
      osc1.start();
      osc2.start();
      src.start();
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.06;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.018 * volume;
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      lfo.start();
      ambient = { g, nodes: [osc1, osc2, src, lfo] };
    } catch (e) {
      ambient = null;
    }
  }

  function stopAmbient() {
    if (!ambient) return;
    try {
      ambient.g.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      const nodes = ambient.nodes;
      setTimeout(() => nodes.forEach((n) => { try { n.stop(); } catch (e) {} }), 700);
    } catch (e) {}
    ambient = null;
  }

  return { init, play, setVolume, startAmbient, stopAmbient, get ready() { return !!ctx; } };
})();
