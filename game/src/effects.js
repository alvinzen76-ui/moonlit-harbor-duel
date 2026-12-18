// Moonlit Harbor Duel — Visual animations, floating numbers, particles, lunges, and screen shake.

import { SUITS } from './cards.js';

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export function createEffects() {
  const effects = {
    floatingTexts: [],
    particles: [],
    cardFlights: [],
    lunges: [],
    flashes: [],
    projectiles: [],
    hoverLift: new Map(),
    shakeMag: 0,
    shakeTime: 0,
    shakeDuration: 0,
    toastText: '',
    toastTimer: 0,
    turnBannerFlash: 0,
  };

  function spawnFloatingText({
    x,
    y,
    text,
    color = '#fff4d6',
    stroke = '#12080a',
    size = 34,
    life = 1.05,
    vy = -56,
    pinned = false,
  }) {
    effects.floatingTexts.push({
      x,
      y,
      text,
      color,
      stroke,
      size,
      age: 0,
      life,
      vy,
      pinned,
    });
  }

  function spawnParticles(x, y, suitId, count = 14, opts = {}) {
    const suit = SUITS[suitId];
    const baseColor = opts.color ?? (suit ? suit.color : '#fbbf24');
    const accent = opts.accent ?? (suit ? suit.accent : '#fff7d6');
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = (opts.speed ?? 120) * (0.45 + Math.random() * 0.85);
      effects.particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (opts.upward ?? 28),
        size: (opts.size ?? 4.5) * (0.6 + Math.random() * 0.8),
        color: i % 3 === 0 ? accent : baseColor,
        age: 0,
        life: (opts.life ?? 0.65) * (0.7 + Math.random() * 0.55),
        gravity: opts.gravity ?? 150,
      });
    }
  }

  function addCardFlight({ card, fromX, fromY, toX, toY, duration = 0.34, flip = true, faceDown = false, isSpell = false }) {
    effects.cardFlights.push({
      card,
      fromX,
      fromY,
      toX,
      toY,
      age: 0,
      duration,
      flip,
      faceDown,
      isSpell,
    });
  }

  function addLunge(uid, dx, dy, duration = 0.34) {
    effects.lunges = effects.lunges.filter((l) => l.uid !== uid);
    effects.lunges.push({ uid, dx, dy, age: 0, duration });
  }

  function addFlash(x, y, w, h, color, duration = 0.32) {
    effects.flashes.push({ x, y, w, h, color, age: 0, duration });
  }

  function addProjectile(fromX, fromY, toX, toY, color, duration = 0.28) {
    effects.projectiles.push({ fromX, fromY, toX, toY, color, age: 0, duration });
  }

  function triggerShake(magnitude = 9, duration = 0.32) {
    effects.shakeMag = Math.max(effects.shakeMag, magnitude);
    effects.shakeTime = 0;
    effects.shakeDuration = Math.max(effects.shakeDuration, duration);
  }

  function showToast(text, duration = 1.9) {
    effects.toastText = text;
    effects.toastTimer = duration;
  }

  function triggerTurnFlash() {
    effects.turnBannerFlash = 0.8;
  }

  function getLungeOffset(uid) {
    const l = effects.lunges.find((item) => item.uid === uid);
    if (!l) return { x: 0, y: 0 };
    const p = Math.min(1, l.age / l.duration);
    // Quick snap forward (0..0.38), smooth recoil back (0.38..1)
    let k;
    if (p < 0.38) {
      k = easeOutCubic(p / 0.38);
    } else {
      k = 1 - easeOutCubic((p - 0.38) / 0.62);
    }
    return { x: l.dx * k, y: l.dy * k };
  }

  function getShakeOffset(time = 0) {
    if (effects.shakeTime >= effects.shakeDuration || effects.shakeDuration <= 0) {
      return { x: 0, y: 0 };
    }
    const decay = 1 - effects.shakeTime / effects.shakeDuration;
    const amp = effects.shakeMag * decay * decay;
    return {
      x: Math.sin(time * 58) * amp,
      y: Math.cos(time * 73) * amp * 0.7,
    };
  }

  function update(dt, hoveredHandUid = null, handCards = []) {
    // Update smooth hover lifts for hand cards
    const activeUids = new Set(handCards.map((c) => c.uid));
    for (const uid of effects.hoverLift.keys()) {
      if (!activeUids.has(uid)) effects.hoverLift.delete(uid);
    }
    for (const c of handCards) {
      const cur = effects.hoverLift.get(c.uid) ?? 0;
      const target = c.uid === hoveredHandUid ? 1 : 0;
      const next = cur + (target - cur) * Math.min(1, dt * 15);
      effects.hoverLift.set(c.uid, Math.abs(next - target) < 0.005 ? target : next);
    }

    // Floating texts
    for (let i = effects.floatingTexts.length - 1; i >= 0; i--) {
      const ft = effects.floatingTexts[i];
      if (ft.pinned) continue;
      ft.age += dt;
      ft.y += ft.vy * dt * (1 - 0.55 * (ft.age / ft.life));
      if (ft.age >= ft.life) effects.floatingTexts.splice(i, 1);
    }

    // Particles
    for (let i = effects.particles.length - 1; i >= 0; i--) {
      const p = effects.particles[i];
      p.age += dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.age >= p.life) effects.particles.splice(i, 1);
    }

    // Card flights
    for (let i = effects.cardFlights.length - 1; i >= 0; i--) {
      const f = effects.cardFlights[i];
      f.age += dt;
      if (f.age >= f.duration) effects.cardFlights.splice(i, 1);
    }

    // Lunges
    for (let i = effects.lunges.length - 1; i >= 0; i--) {
      const l = effects.lunges[i];
      l.age += dt;
      if (l.age >= l.duration) effects.lunges.splice(i, 1);
    }

    // Flashes
    for (let i = effects.flashes.length - 1; i >= 0; i--) {
      const f = effects.flashes[i];
      f.age += dt;
      if (f.age >= f.duration) effects.flashes.splice(i, 1);
    }

    // Projectiles
    for (let i = effects.projectiles.length - 1; i >= 0; i--) {
      const p = effects.projectiles[i];
      p.age += dt;
      if (p.age >= p.duration) effects.projectiles.splice(i, 1);
    }

    if (effects.shakeTime < effects.shakeDuration) {
      effects.shakeTime += dt;
      if (effects.shakeTime >= effects.shakeDuration) {
        effects.shakeMag = 0;
        effects.shakeDuration = 0;
      }
    }

    if (effects.toastTimer > 0) {
      effects.toastTimer = Math.max(0, effects.toastTimer - dt);
    }
    if (effects.turnBannerFlash > 0) {
      effects.turnBannerFlash = Math.max(0, effects.turnBannerFlash - dt);
    }
  }

  function clear() {
    effects.floatingTexts.length = 0;
    effects.particles.length = 0;
    effects.cardFlights.length = 0;
    effects.lunges.length = 0;
    effects.flashes.length = 0;
    effects.projectiles.length = 0;
    effects.hoverLift.clear();
    effects.shakeMag = 0;
    effects.shakeTime = 0;
    effects.shakeDuration = 0;
    effects.toastText = '';
    effects.toastTimer = 0;
    effects.turnBannerFlash = 0;
  }

  return {
    data: effects,
    spawnFloatingText,
    spawnParticles,
    addCardFlight,
    addLunge,
    addFlash,
    addProjectile,
    triggerShake,
    showToast,
    triggerTurnFlash,
    getLungeOffset,
    getShakeOffset,
    update,
    clear,
  };
}
