// Moonlit Harbor Duel — Zero-dependency WebAudio sound synthesizer.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let noiseBuffer = null;

  function ensureContext() {
    if (muted) return null;
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (!noiseBuffer && ctx) {
        const len = Math.floor(ctx.sampleRate * 0.4);
        noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function tone(ac, { type = 'sine', freq = 440, endFreq = null, delay = 0, dur = 0.15, gain = 0.12 }) {
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + Math.min(0.014, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(ac, { filterType = 'bandpass', freq = 1400, endFreq = 600, q = 1.4, delay = 0, dur = 0.12, gain = 0.08 }) {
    if (!noiseBuffer) return;
    const now = ac.currentTime + delay;
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ac.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(freq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, endFreq), now + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(ac.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  return {
    isMuted() {
      return muted;
    },
    setMuted(flag) {
      muted = Boolean(flag);
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    unlock() {
      ensureContext();
    },

    playButton() {
      const ac = ensureContext();
      if (!ac) return;
      tone(ac, { type: 'triangle', freq: 620, endFreq: 860, dur: 0.06, gain: 0.07 });
    },

    playDeal() {
      const ac = ensureContext();
      if (!ac) return;
      noise(ac, { filterType: 'bandpass', freq: 2100, endFreq: 750, q: 1.5, dur: 0.09, gain: 0.09 });
      tone(ac, { type: 'sine', freq: 340, endFreq: 210, dur: 0.06, gain: 0.04 });
    },

    playCardThock() {
      const ac = ensureContext();
      if (!ac) return;
      tone(ac, { type: 'triangle', freq: 185, endFreq: 68, dur: 0.11, gain: 0.18 });
      noise(ac, { filterType: 'lowpass', freq: 900, endFreq: 260, q: 0.8, dur: 0.055, gain: 0.09 });
    },

    playComboChime() {
      const ac = ensureContext();
      if (!ac) return;
      tone(ac, { type: 'sine', freq: 659.25, dur: 0.18, gain: 0.09 });
      tone(ac, { type: 'triangle', freq: 987.77, delay: 0.055, dur: 0.22, gain: 0.09 });
      tone(ac, { type: 'sine', freq: 1318.5, delay: 0.11, dur: 0.28, gain: 0.08 });
    },

    playHit(heavy = false) {
      const ac = ensureContext();
      if (!ac) return;
      tone(ac, { type: 'triangle', freq: heavy ? 145 : 170, endFreq: 38, dur: heavy ? 0.22 : 0.15, gain: heavy ? 0.24 : 0.18 });
      tone(ac, { type: 'sawtooth', freq: heavy ? 95 : 120, endFreq: 42, dur: 0.11, gain: 0.08 });
      noise(ac, { filterType: 'lowpass', freq: heavy ? 1200 : 950, endFreq: 180, q: 1.0, dur: heavy ? 0.14 : 0.09, gain: 0.13 });
    },

    playSpell(suit) {
      const ac = ensureContext();
      if (!ac) return;
      if (suit === 'ember') {
        noise(ac, { filterType: 'bandpass', freq: 1100, endFreq: 380, q: 1.8, dur: 0.22, gain: 0.12 });
        tone(ac, { type: 'sawtooth', freq: 240, endFreq: 520, dur: 0.18, gain: 0.06 });
      } else if (suit === 'tide') {
        noise(ac, { filterType: 'bandpass', freq: 720, endFreq: 1500, q: 2.2, dur: 0.25, gain: 0.1 });
        tone(ac, { type: 'sine', freq: 392, endFreq: 587, dur: 0.24, gain: 0.08 });
      } else if (suit === 'gale') {
        noise(ac, { filterType: 'highpass', freq: 1200, endFreq: 2400, q: 1.2, dur: 0.2, gain: 0.07 });
        tone(ac, { type: 'triangle', freq: 523, endFreq: 880, dur: 0.22, gain: 0.08 });
      } else {
        tone(ac, { type: 'triangle', freq: 310, endFreq: 220, dur: 0.22, gain: 0.12 });
        tone(ac, { type: 'sine', freq: 620, endFreq: 510, dur: 0.18, gain: 0.07 });
      }
    },

    playHeal() {
      const ac = ensureContext();
      if (!ac) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        tone(ac, { type: 'sine', freq: f, delay: idx * 0.065, dur: 0.26, gain: 0.08 });
      });
    },

    playArmour() {
      const ac = ensureContext();
      if (!ac) return;
      tone(ac, { type: 'triangle', freq: 380, endFreq: 340, dur: 0.22, gain: 0.12 });
      tone(ac, { type: 'sine', freq: 740, endFreq: 690, dur: 0.2, gain: 0.07 });
      tone(ac, { type: 'sine', freq: 1180, endFreq: 1120, dur: 0.16, gain: 0.04 });
    },

    playBuff() {
      const ac = ensureContext();
      if (!ac) return;
      [440, 554.37, 659.25, 880].forEach((f, idx) => {
        tone(ac, { type: 'triangle', freq: f, delay: idx * 0.05, dur: 0.2, gain: 0.07 });
      });
    },

    playUnitDie() {
      const ac = ensureContext();
      if (!ac) return;
      tone(ac, { type: 'triangle', freq: 210, endFreq: 72, dur: 0.24, gain: 0.11 });
      noise(ac, { filterType: 'bandpass', freq: 900, endFreq: 260, q: 1.1, dur: 0.18, gain: 0.08 });
    },

    playTurnBanner(isPlayer) {
      const ac = ensureContext();
      if (!ac) return;
      if (isPlayer) {
        tone(ac, { type: 'sine', freq: 523.25, dur: 0.22, gain: 0.07 });
        tone(ac, { type: 'triangle', freq: 783.99, delay: 0.08, dur: 0.28, gain: 0.07 });
      } else {
        tone(ac, { type: 'sine', freq: 329.63, dur: 0.22, gain: 0.06 });
        tone(ac, { type: 'triangle', freq: 261.63, delay: 0.09, dur: 0.26, gain: 0.06 });
      }
    },

    playVictory() {
      const ac = ensureContext();
      if (!ac) return;
      const notes = [392.0, 523.25, 659.25, 783.99, 987.77, 1046.5];
      notes.forEach((f, idx) => {
        tone(ac, { type: 'triangle', freq: f, delay: idx * 0.09, dur: 0.42, gain: 0.11 });
        tone(ac, { type: 'sine', freq: f * 2, delay: idx * 0.09, dur: 0.3, gain: 0.035 });
      });
    },

    playDefeat() {
      const ac = ensureContext();
      if (!ac) return;
      const notes = [293.66, 261.63, 233.08, 196.0];
      notes.forEach((f, idx) => {
        tone(ac, { type: 'sawtooth', freq: f * 0.5, delay: idx * 0.18, dur: 0.55, gain: 0.06 });
        tone(ac, { type: 'triangle', freq: f, delay: idx * 0.18, dur: 0.5, gain: 0.09 });
      });
    },
  };
}
