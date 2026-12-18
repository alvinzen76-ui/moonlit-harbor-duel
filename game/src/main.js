// Moonlit Harbor Duel — Main entry, input handling, AI pacing, game loop, and deterministic shot scenes.

import { createAudio } from './audio.js';
import { SUITS, makeCardInstance } from './cards.js';
import { createEffects } from './effects.js';
import {
  LOGICAL_H,
  LOGICAL_W,
  getBoardCardRects,
  getBoardSlotCenter,
  getDeckRect,
  getEndScreenButtonRects,
  getEndTurnRect,
  getHandCardRects,
  getHandSlotCenter,
  getHelpCloseRect,
  getHeroPanelRect,
  getTitleButtonRects,
  getTopButtonRects,
  renderFrame,
} from './render.js';
import {
  canPlayCard,
  createGameState,
  endPlayerTurn,
  executeAiStep,
  getValidAttackTargets,
  playCard,
  resolveAttack,
} from './state.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const audio = createAudio();
const effects = createEffects();

// Parse ?shot=...&seed=N
const urlParams = new URLSearchParams(window.location.search);
const shotParam = urlParams.get('shot');
const rawSeed = urlParams.get('seed');
const explicitSeed =
  rawSeed !== null && rawSeed.trim() !== '' && Number.isFinite(Number(rawSeed))
    ? Math.trunc(Number(rawSeed))
    : null;
const initialSeed = explicitSeed ?? 20261218;

let matchCounter = 0;
let shotSettled = Boolean(shotParam);
let animTime = shotSettled ? 2.4 : 0;
let lastTimestamp = 0;

const ui = {
  mouseX: LOGICAL_W / 2,
  mouseY: LOGICAL_H / 2,
  hoveredHandUid: null,
  hoveredBoardUid: null,
  hoveredHeroSide: null,
  hoveredButton: null,
  muted: false,
  titleDifficulty: 'calm',
};

let state = null;

// ---------------------------------------------------------------------------
// Deterministic Screenshot Scene Poses (?shot=cover|title|victory|defeat)
// ---------------------------------------------------------------------------

function makeUnit(cardId, owner, overrides = {}) {
  const card = makeCardInstance(cardId, owner);
  return Object.assign(card, overrides);
}

function buildCoverScene(seed) {
  const s = createGameState({ difficulty: 'calm', seed, phase: 'playing' });

  s.turn = 5;
  s.activeSide = 'player';
  s.lastSuitPlayed = 'ember';
  s.logText = 'Lantern Hound seared Reef Golem for 3!';

  // Player: Life 18, Energy 5/7, 3 board creatures, 6 readable hand cards
  s.player.life = 18;
  s.player.maxLife = 24;
  s.player.armour = 2;
  s.player.energy = 5;
  s.player.maxEnergy = 7;
  s.player.cardsPlayed = 8;

  s.player.board = [
    makeUnit('pier_bollard', 'player', { hp: 4, canAttack: true, attackedThisTurn: false }),
    makeUnit('lantern_hound', 'player', { hp: 2, canAttack: true, attackedThisTurn: false }),
    makeUnit('zephyr_lookout', 'player', { hp: 3, canAttack: false, attackedThisTurn: true }),
  ];

  s.player.hand = [
    makeUnit('flare_shot', 'player'),
    makeUnit('brazier_corsair', 'player'),
    makeUnit('kelp_warden', 'player'),
    makeUnit('starlight_breeze', 'player'),
    makeUnit('gale_charm', 'player'),
    makeUnit('beacon_titan', 'player'),
  ];

  // Realistic remaining deck & discard counts
  s.player.deck = s.player.deck.slice(0, 9);
  s.player.discard = [
    makeUnit('cinder_gull', 'player'),
    makeUnit('harbor_crab', 'player'),
    makeUnit('moonwater_vial', 'player'),
    makeUnit('tide_sprite', 'player'),
    makeUnit('ironclad_ward', 'player'),
    makeUnit('squall_tern', 'player'),
  ];

  // Vesper: Life 15, 3 board creatures, 5 opponent hand card backs
  s.ai.life = 15;
  s.ai.maxLife = 24;
  s.ai.armour = 0;
  s.ai.energy = 0;
  s.ai.maxEnergy = 6;
  s.ai.cardsPlayed = 7;

  s.ai.board = [
    makeUnit('harbor_crab', 'ai', { hp: 2, maxHp: 3 }),
    makeUnit('reef_golem', 'ai', { hp: 3, maxHp: 6 }),
    makeUnit('squall_tern', 'ai', { hp: 2, maxHp: 2 }),
  ];

  s.ai.hand = [
    makeUnit('salt_wave', 'ai'),
    makeUnit('lantern_hound', 'ai'),
    makeUnit('flare_shot', 'ai'),
    makeUnit('pier_bollard', 'ai'),
    makeUnit('tide_sprite', 'ai'),
  ];
  s.ai.deck = s.ai.deck.slice(0, 10);
  s.ai.discard = [
    makeUnit('cinder_gull', 'ai'),
    makeUnit('gale_charm', 'ai'),
    makeUnit('moonwater_vial', 'ai'),
    makeUnit('zephyr_lookout', 'ai'),
    makeUnit('ironclad_ward', 'ai'),
    makeUnit('brazier_corsair', 'ai'),
  ];

  // Pinned floating damage number + crisp deterministic sparks over Vesper's Reef Golem
  effects.clear();
  const hitPos = getBoardSlotCenter('ai', 1, s.ai.board.length);
  effects.spawnFloatingText({
    x: hitPos.x,
    y: hitPos.y - 22,
    text: '-3',
    color: '#fb923c',
    stroke: '#1a0606',
    size: 48,
    pinned: true,
  });

  // Deterministic frozen sparks around the impact point
  const sparkAngles = [-2.4, -1.7, -0.9, -0.25, 0.45, 1.2, 2.05, 2.8];
  for (let i = 0; i < sparkAngles.length; i++) {
    const a = sparkAngles[i];
    const dist = 24 + (i % 3) * 14;
    effects.data.particles.push({
      x: hitPos.x + Math.cos(a) * dist,
      y: hitPos.y - 18 + Math.sin(a) * dist * 0.75,
      vx: Math.cos(a) * 60,
      vy: Math.sin(a) * 60,
      size: i % 2 === 0 ? 5.2 : 3.8,
      color: i % 3 === 0 ? '#fef08a' : '#fb923c',
      age: 0.14,
      life: 0.75,
      gravity: 110,
    });
  }

  return s;
}

function buildVictoryScene(seed) {
  const s = createGameState({ difficulty: 'calm', seed, phase: 'victory' });
  s.turn = 7;
  s.activeSide = 'player';
  s.player.life = 14;
  s.player.maxLife = 24;
  s.player.armour = 4;
  s.player.energy = 3;
  s.player.maxEnergy = 8;
  s.player.cardsPlayed = 13;
  s.player.board = [
    makeUnit('beacon_titan', 'player', { hp: 5, maxHp: 6 }),
    makeUnit('kelp_warden', 'player', { hp: 4, maxHp: 6 }),
    makeUnit('brazier_corsair', 'player', { hp: 3, maxHp: 3 }),
  ];
  s.player.hand = [
    makeUnit('moonwater_vial', 'player'),
    makeUnit('flare_shot', 'player'),
    makeUnit('squall_tern', 'player'),
  ];
  s.player.deck = s.player.deck.slice(0, 6);
  s.ai.life = 0;
  s.ai.maxLife = 24;
  s.ai.energy = 0;
  s.ai.maxEnergy = 7;
  s.ai.cardsPlayed = 11;
  s.ai.board = [];
  s.ai.hand = s.ai.hand.slice(0, 2);
  s.ai.deck = s.ai.deck.slice(0, 8);
  s.logText = 'Captain Vesper retreats into the harbor fog!';
  effects.clear();
  return s;
}

function buildDefeatScene(seed) {
  const s = createGameState({ difficulty: 'stormy', seed, phase: 'defeat' });
  s.turn = 8;
  s.activeSide = 'ai';
  s.player.life = 0;
  s.player.maxLife = 24;
  s.player.armour = 0;
  s.player.energy = 0;
  s.player.maxEnergy = 8;
  s.player.cardsPlayed = 12;
  s.player.board = [];
  s.player.hand = [
    makeUnit('reef_golem', 'player'),
    makeUnit('salt_wave', 'player'),
    makeUnit('lantern_hound', 'player'),
    makeUnit('gale_charm', 'player'),
  ];
  s.player.deck = s.player.deck.slice(0, 5);
  s.ai.life = 9;
  s.ai.maxLife = 28;
  s.ai.energy = 2;
  s.ai.maxEnergy = 8;
  s.ai.cardsPlayed = 15;
  s.ai.board = [
    makeUnit('beacon_titan', 'ai', { hp: 6, maxHp: 6 }),
    makeUnit('reef_golem', 'ai', { hp: 4, maxHp: 6 }),
    makeUnit('lantern_hound', 'ai', { hp: 2, maxHp: 2 }),
  ];
  s.ai.hand = s.ai.hand.slice(0, 3);
  s.ai.deck = s.ai.deck.slice(0, 4);
  s.logText = 'Your lantern fades beneath the tide.';
  effects.clear();
  return s;
}

function initFromParams() {
  effects.clear();
  if (shotParam === 'cover') {
    state = buildCoverScene(initialSeed);
  } else if (shotParam === 'victory') {
    state = buildVictoryScene(initialSeed);
  } else if (shotParam === 'defeat') {
    state = buildDefeatScene(initialSeed);
  } else if (shotParam === 'title') {
    state = createGameState({ difficulty: 'calm', seed: initialSeed, phase: 'title' });
  } else {
    state = createGameState({ difficulty: 'calm', seed: initialSeed, phase: 'title' });
  }
}

function nextMatchSeed() {
  const seed = explicitSeed !== null && matchCounter === 0
    ? explicitSeed
    : initialSeed + matchCounter * 137;
  matchCounter += 1;
  return seed;
}

function startNewDuel(difficulty = state ? state.difficulty : 'calm') {
  shotSettled = false;
  effects.clear();
  state = createGameState({
    difficulty,
    seed: nextMatchSeed(),
    phase: 'playing',
  });
  ui.titleDifficulty = difficulty;
  audio.playTurnBanner(true);
  effects.triggerTurnFlash();
}

// ---------------------------------------------------------------------------
// Game Event -> Audio & Visual Effects Bridge
// ---------------------------------------------------------------------------

function heroCrestCenter(side) {
  const rect = getHeroPanelRect(side);
  if (side === 'ai') {
    return { x: rect.x + rect.w - 40, y: rect.y + 44 };
  }
  return { x: rect.x + 136, y: rect.y + 54 };
}

function handleGameEvent(ev) {
  switch (ev.type) {
    case 'draw': {
      audio.playDeal();
      const deckRect = getDeckRect(ev.side);
      const count = state[ev.side].hand.length;
      const dest = getHandSlotCenter(ev.side, ev.handIndex, count);
      effects.addCardFlight({
        card: ev.card,
        fromX: deckRect.cx,
        fromY: deckRect.cy,
        toX: dest.x,
        toY: dest.y,
        duration: 0.28,
        flip: ev.side === 'player',
        faceDown: ev.side === 'ai',
      });
      break;
    }

    case 'play_card': {
      const { side, card, handIndex, boardIndex, target, wasCombo } = ev;
      if (card.type === 'creature') {
        audio.playCardThock();
      } else {
        audio.playSpell(card.suit);
      }
      if (wasCombo) audio.playComboChime();

      const from = getHandSlotCenter(side, handIndex, state[side].hand.length + 1);
      let to = { x: LOGICAL_W / 2, y: 290 };
      if (card.type === 'creature') {
        to = getBoardSlotCenter(side, boardIndex, state[side].board.length);
      } else if (target && target.kind === 'hero') {
        to = heroCrestCenter(target.side);
      } else if (target && target.kind === 'unit') {
        const list = state[target.side].board;
        const idx = list.findIndex((u) => u.uid === target.uid);
        if (idx >= 0) to = getBoardSlotCenter(target.side, idx, list.length);
      }

      effects.addCardFlight({
        card,
        fromX: from.x,
        fromY: from.y,
        toX: to.x,
        toY: to.y,
        duration: 0.30,
        flip: side === 'ai',
        faceDown: false,
        isSpell: card.type === 'spell',
      });

      if (card.type === 'spell' && target) {
        const suit = SUITS[card.suit] ?? SUITS.ember;
        effects.addProjectile(from.x, from.y, to.x, to.y, suit.color, 0.24);
      }

      effects.spawnParticles(to.x, to.y, card.suit, card.type === 'spell' ? 18 : 12);
      if (wasCombo) {
        effects.spawnFloatingText({
          x: to.x,
          y: to.y - 44,
          text: 'COMBO -1',
          color: '#6ee7b7',
          stroke: '#042f2e',
          size: 28,
          life: 1.0,
        });
      }
      break;
    }

    case 'blast': {
      const from = getBoardSlotCenter(ev.fromSide, ev.boardIndex, state[ev.fromSide].board.length);
      const to = heroCrestCenter(ev.toSide);
      const suit = SUITS[ev.suit] ?? SUITS.ember;
      effects.addProjectile(from.x, from.y, to.x, to.y, suit.color, 0.26);
      break;
    }

    case 'attack': {
      const from = getBoardSlotCenter(ev.attackerSide, ev.attackerIndex, state[ev.attackerSide].board.length);
      const to =
        ev.target.kind === 'hero'
          ? heroCrestCenter(ev.target.side)
          : getBoardSlotCenter(ev.target.side, ev.target.boardIndex, state[ev.target.side].board.length);
      effects.addLunge(ev.attackerUid, (to.x - from.x) * 0.42, (to.y - from.y) * 0.42, 0.34);
      audio.playHit(ev.target.kind === 'hero');
      break;
    }

    case 'damage_unit': {
      const pos = getBoardSlotCenter(ev.side, ev.boardIndex, state[ev.side].board.length);
      effects.spawnFloatingText({
        x: pos.x,
        y: pos.y - 18,
        text: `-${ev.amount}`,
        color: '#fb923c',
        stroke: '#1a0606',
        size: 42,
      });
      effects.spawnParticles(pos.x, pos.y, ev.suit ?? 'ember', 14, { color: '#fb923c', accent: '#fef08a' });
      effects.addFlash(pos.x - 66, pos.y - 74, 132, 148, 'rgba(248, 113, 113, 0.55)', 0.25);
      audio.playHit(ev.amount >= 4);
      effects.triggerShake(ev.amount >= 4 ? 10 : 6, 0.24);
      break;
    }

    case 'damage_hero': {
      const pos = heroCrestCenter(ev.side);
      const onlyArmour = ev.absorbed > 0 && ev.lifeLost === 0;
      effects.spawnFloatingText({
        x: pos.x,
        y: pos.y - 16,
        text: onlyArmour ? `-${ev.amount} ARM` : `-${ev.amount}`,
        color: onlyArmour ? '#fde68a' : '#f87171',
        stroke: '#1a0606',
        size: onlyArmour ? 34 : 44,
      });
      effects.spawnParticles(pos.x, pos.y, onlyArmour ? 'stone' : 'ember', 18, {
        color: onlyArmour ? '#fbbf24' : '#ef4444',
      });
      audio.playHit(ev.amount >= 4);
      effects.triggerShake(ev.amount >= 4 ? 12 : 7, 0.30);
      break;
    }

    case 'heal_hero': {
      const pos = heroCrestCenter(ev.side);
      effects.spawnFloatingText({
        x: pos.x,
        y: pos.y - 16,
        text: `+${ev.amount}`,
        color: '#6ee7b7',
        stroke: '#042f2e',
        size: 40,
      });
      effects.spawnParticles(pos.x, pos.y, 'tide', 14, {
        color: '#34d399',
        accent: '#ccfbf1',
        upward: 65,
        gravity: 40,
      });
      audio.playHeal();
      break;
    }

    case 'armour': {
      const pos = heroCrestCenter(ev.side);
      effects.spawnFloatingText({
        x: pos.x,
        y: pos.y - 18,
        text: `+${ev.amount} ARMOUR`,
        color: '#fde68a',
        stroke: '#271504',
        size: 28,
      });
      effects.spawnParticles(pos.x, pos.y, 'stone', 14);
      audio.playArmour();
      break;
    }

    case 'buff_unit': {
      const pos = getBoardSlotCenter(ev.side, ev.boardIndex, state[ev.side].board.length);
      effects.spawnFloatingText({
        x: pos.x,
        y: pos.y - 18,
        text: `+${ev.buffAtk}/+${ev.buffHp}`,
        color: '#e9d5ff',
        stroke: '#2e1065',
        size: 36,
      });
      effects.spawnParticles(pos.x, pos.y, 'gale', 16, { upward: 55, gravity: 45 });
      audio.playBuff();
      break;
    }

    case 'unit_died': {
      const pos = getBoardSlotCenter(ev.side, ev.boardIndex, state[ev.side].board.length);
      effects.spawnParticles(pos.x, pos.y, ev.unit.suit, 18, { speed: 150 });
      audio.playUnitDie();
      break;
    }

    case 'turn_start': {
      effects.triggerTurnFlash();
      audio.playTurnBanner(ev.side === 'player');
      break;
    }

    case 'toast': {
      effects.showToast(ev.text);
      break;
    }

    case 'victory': {
      audio.playVictory();
      effects.spawnParticles(LOGICAL_W / 2, 220, 'stone', 32, { speed: 210, life: 1.2, upward: 80 });
      break;
    }

    case 'defeat': {
      audio.playDefeat();
      break;
    }

    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Player Actions (shared by mouse click and keyboard shortcuts)
// ---------------------------------------------------------------------------

function activateHandCardByIndex(index) {
  if (state.phase !== 'playing' || state.activeSide !== 'player' || state.helpOpen) return;
  const card = state.player.hand[index];
  if (!card) return;

  // Clicking/pressing same pending spell toggles targeting off
  if (state.pendingSpellUid === card.uid) {
    state.pendingSpellUid = null;
    audio.playButton();
    return;
  }

  const check = canPlayCard(state, 'player', card);
  if (!check.ok) {
    effects.showToast(check.reason);
    audio.playButton();
    return;
  }

  if (card.type === 'spell' && (card.target === 'enemy' || card.target === 'ally_creature')) {
    state.pendingSpellUid = card.uid;
    state.selectedAttackerUid = null;
    audio.playButton();
    return;
  }

  playCard(state, 'player', card.uid, null, handleGameEvent);
}

function cancelSelection() {
  if (state.helpOpen) {
    state.helpOpen = false;
    audio.playButton();
    return;
  }
  if (state.pendingSpellUid || state.selectedAttackerUid) {
    state.pendingSpellUid = null;
    state.selectedAttackerUid = null;
    audio.playButton();
  }
}

function toggleMute() {
  ui.muted = audio.toggleMute();
  if (!ui.muted) audio.playButton();
}

function toggleHelp() {
  state.helpOpen = !state.helpOpen;
  audio.playButton();
}

// ---------------------------------------------------------------------------
// Hit Testing & Pointer Handling
// ---------------------------------------------------------------------------

function hitRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

function toLogicalCoords(clientX, clientY) {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: ((clientX - bounds.left) / bounds.width) * LOGICAL_W,
    y: ((clientY - bounds.top) / bounds.height) * LOGICAL_H,
  };
}

function updateHoverState(px, py) {
  ui.mouseX = px;
  ui.mouseY = py;
  ui.hoveredHandUid = null;
  ui.hoveredBoardUid = null;
  ui.hoveredHeroSide = null;
  ui.hoveredButton = null;

  let pointer = false;

  if (state.helpOpen) {
    const closeRect = getHelpCloseRect();
    if (hitRect(px, py, closeRect) || !hitRect(px, py, closeRect.modal)) {
      if (hitRect(px, py, closeRect)) ui.hoveredButton = 'helpClose';
      pointer = true;
    }
    canvas.style.cursor = pointer ? 'pointer' : 'default';
    return;
  }

  if (state.phase === 'title') {
    const btns = getTitleButtonRects();
    for (const [key, r] of Object.entries(btns)) {
      if (hitRect(px, py, r)) {
        ui.hoveredButton = key;
        if (key === 'calm' || key === 'stormy') ui.titleDifficulty = key;
        pointer = true;
        break;
      }
    }
    canvas.style.cursor = pointer ? 'pointer' : 'default';
    return;
  }

  if (state.phase === 'victory' || state.phase === 'defeat') {
    const btns = getEndScreenButtonRects();
    for (const [key, r] of Object.entries(btns)) {
      if (hitRect(px, py, r)) {
        ui.hoveredButton = key;
        pointer = true;
        break;
      }
    }
    canvas.style.cursor = pointer ? 'pointer' : 'default';
    return;
  }

  // Playing phase: top buttons
  const topBtns = getTopButtonRects();
  for (const [key, r] of Object.entries(topBtns)) {
    if (hitRect(px, py, r)) {
      ui.hoveredButton = key;
      pointer = true;
    }
  }

  // End turn button
  if (state.activeSide === 'player' && hitRect(px, py, getEndTurnRect())) {
    ui.hoveredButton = 'endTurn';
    pointer = true;
  }

  // Opponent hero panel (clickable when targeting)
  if (hitRect(px, py, getHeroPanelRect('ai'))) {
    ui.hoveredHeroSide = 'ai';
    if (state.activeSide === 'player' && (state.selectedAttackerUid || state.pendingSpellUid)) {
      pointer = true;
    }
  }

  // Hand cards (reverse order so visually topmost card wins if 7-card slight overlap)
  const handRects = getHandCardRects(state.player.hand, effects.data.hoverLift, state.pendingSpellUid);
  for (let i = handRects.length - 1; i >= 0; i--) {
    const r = handRects[i];
    if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.baseY + r.h) {
      ui.hoveredHandUid = r.card.uid;
      if (state.activeSide === 'player' && canPlayCard(state, 'player', r.card).ok) {
        pointer = true;
      }
      break;
    }
  }

  // Board units
  if (!ui.hoveredHandUid) {
    for (const r of getBoardCardRects('ai', state.ai.board)) {
      if (hitRect(px, py, r)) {
        ui.hoveredBoardUid = r.unit.uid;
        if (state.activeSide === 'player' && (state.selectedAttackerUid || state.pendingSpellUid)) {
          pointer = true;
        }
        break;
      }
    }
    for (const r of getBoardCardRects('player', state.player.board)) {
      if (hitRect(px, py, r)) {
        ui.hoveredBoardUid = r.unit.uid;
        if (state.activeSide === 'player') {
          if (state.pendingSpellUid) {
            const sp = state.player.hand.find((c) => c.uid === state.pendingSpellUid);
            if (sp && sp.target === 'ally_creature') pointer = true;
          } else if (r.unit.canAttack && !r.unit.attackedThisTurn && r.unit.atk > 0) {
            pointer = true;
          }
        }
        break;
      }
    }
  }

  canvas.style.cursor = pointer ? 'pointer' : 'default';
}

function handleClick(px, py) {
  audio.unlock();
  shotSettled = false;

  // Help modal open: close on X or click outside modal
  if (state.helpOpen) {
    const closeRect = getHelpCloseRect();
    if (hitRect(px, py, closeRect) || !hitRect(px, py, closeRect.modal)) {
      state.helpOpen = false;
      audio.playButton();
    }
    return;
  }

  // Title screen
  if (state.phase === 'title') {
    const btns = getTitleButtonRects();
    if (hitRect(px, py, btns.calm)) {
      startNewDuel('calm');
      return;
    }
    if (hitRect(px, py, btns.stormy)) {
      startNewDuel('stormy');
      return;
    }
    if (hitRect(px, py, btns.help)) {
      toggleHelp();
      return;
    }
    if (hitRect(px, py, btns.mute)) {
      toggleMute();
      return;
    }
    return;
  }

  // Victory / Defeat screen
  if (state.phase === 'victory' || state.phase === 'defeat') {
    const btns = getEndScreenButtonRects();
    if (hitRect(px, py, btns.playAgain)) {
      startNewDuel(state.difficulty);
      return;
    }
    if (hitRect(px, py, btns.title)) {
      audio.playButton();
      effects.clear();
      state = createGameState({ difficulty: state.difficulty, seed: nextMatchSeed(), phase: 'title' });
      return;
    }
    return;
  }

  // Playing phase: top utility buttons
  const topBtns = getTopButtonRects();
  if (hitRect(px, py, topBtns.help)) {
    toggleHelp();
    return;
  }
  if (hitRect(px, py, topBtns.mute)) {
    toggleMute();
    return;
  }
  if (hitRect(px, py, topBtns.restart)) {
    startNewDuel(state.difficulty);
    return;
  }

  if (state.activeSide !== 'player') return;

  // End Turn button
  if (hitRect(px, py, getEndTurnRect())) {
    audio.playButton();
    endPlayerTurn(state, handleGameEvent);
    return;
  }

  // Hand cards (reverse order matches visual overlap order)
  const handRects = getHandCardRects(state.player.hand, effects.data.hoverLift, state.pendingSpellUid);
  for (let i = handRects.length - 1; i >= 0; i--) {
    const r = handRects[i];
    if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.baseY + r.h) {
      activateHandCardByIndex(r.index);
      return;
    }
  }

  // Opponent hero portrait (target for attacker or enemy spell)
  if (hitRect(px, py, getHeroPanelRect('ai'))) {
    if (state.selectedAttackerUid) {
      resolveAttack(state, 'player', state.selectedAttackerUid, { kind: 'hero', side: 'ai' }, handleGameEvent);
      return;
    }
    if (state.pendingSpellUid) {
      const sp = state.player.hand.find((c) => c.uid === state.pendingSpellUid);
      if (sp && sp.target === 'enemy') {
        playCard(state, 'player', sp.uid, { kind: 'hero', side: 'ai' }, handleGameEvent);
        return;
      }
    }
  }

  // Opponent board units
  for (const r of getBoardCardRects('ai', state.ai.board)) {
    if (hitRect(px, py, r)) {
      if (state.selectedAttackerUid) {
        resolveAttack(
          state,
          'player',
          state.selectedAttackerUid,
          { kind: 'unit', side: 'ai', uid: r.unit.uid },
          handleGameEvent,
        );
        return;
      }
      if (state.pendingSpellUid) {
        const sp = state.player.hand.find((c) => c.uid === state.pendingSpellUid);
        if (sp && sp.target === 'enemy') {
          playCard(state, 'player', sp.uid, { kind: 'unit', side: 'ai', uid: r.unit.uid }, handleGameEvent);
          return;
        }
      }
      return;
    }
  }

  // Player board units (either buff target for ally_creature spell, or select attacker)
  for (const r of getBoardCardRects('player', state.player.board)) {
    if (hitRect(px, py, r)) {
      if (state.pendingSpellUid) {
        const sp = state.player.hand.find((c) => c.uid === state.pendingSpellUid);
        if (sp && sp.target === 'ally_creature') {
          playCard(state, 'player', sp.uid, { kind: 'unit', side: 'player', uid: r.unit.uid }, handleGameEvent);
          return;
        }
        if (sp && sp.target === 'enemy') {
          effects.showToast(`Choose an enemy unit or Capt. Vesper for ${sp.name}.`, 1.4);
          return;
        }
      }
      if (state.selectedAttackerUid === r.unit.uid) {
        state.selectedAttackerUid = null;
        audio.playButton();
        return;
      }
      if (r.unit.canAttack && !r.unit.attackedThisTurn && r.unit.atk > 0) {
        state.selectedAttackerUid = r.unit.uid;
        state.pendingSpellUid = null;
        audio.playButton();
        const valid = getValidAttackTargets(state, 'player');
        if (valid.mustHitGuard) {
          effects.showToast('Target a GUARD enemy unit first.', 1.4);
        }
      } else {
        effects.showToast(r.unit.attackedThisTurn ? 'Already attacked this turn.' : 'Ready to attack next turn.', 1.3);
      }
      return;
    }
  }

  // Clicking empty space cancels targeting
  cancelSelection();
}

canvas.addEventListener('mousemove', (e) => {
  const { x, y } = toLogicalCoords(e.clientX, e.clientY);
  updateHoverState(x, y);
});

canvas.addEventListener('mouseleave', () => {
  ui.hoveredHandUid = null;
  ui.hoveredBoardUid = null;
  ui.hoveredHeroSide = null;
  ui.hoveredButton = null;
  canvas.style.cursor = 'default';
});

canvas.addEventListener('mousedown', (e) => {
  if (e.button === 2) {
    e.preventDefault();
    cancelSelection();
    return;
  }
  if (e.button !== 0) return;
  const { x, y } = toLogicalCoords(e.clientX, e.clientY);
  handleClick(x, y);
  updateHoverState(x, y);
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Keyboard Controls: 1-7, Space, Enter, R, H, M, Esc, ArrowLeft/Right on title
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  audio.unlock();

  const key = e.key;
  if (key === 'Escape') {
    e.preventDefault();
    shotSettled = false;
    cancelSelection();
    return;
  }

  if (key === 'h' || key === 'H') {
    e.preventDefault();
    shotSettled = false;
    toggleHelp();
    return;
  }

  if (key === 'm' || key === 'M') {
    e.preventDefault();
    toggleMute();
    return;
  }

  if (state.helpOpen) return;

  if (state.phase === 'title') {
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
      ui.titleDifficulty = 'calm';
      audio.playButton();
      return;
    }
    if (key === 'ArrowRight' || key === 'd' || key === 'D') {
      ui.titleDifficulty = 'stormy';
      audio.playButton();
      return;
    }
    if (key === 'Enter' || key === ' ') {
      e.preventDefault();
      startNewDuel(ui.titleDifficulty);
      return;
    }
    return;
  }

  if (state.phase === 'victory' || state.phase === 'defeat') {
    if (key === 'Enter' || key === 'r' || key === 'R') {
      e.preventDefault();
      startNewDuel(state.difficulty);
    }
    return;
  }

  // Playing phase keys
  if (key >= '1' && key <= '7') {
    e.preventDefault();
    shotSettled = false;
    activateHandCardByIndex(Number(key) - 1);
    return;
  }

  if (key === ' ' || e.code === 'Space') {
    e.preventDefault();
    shotSettled = false;
    if (state.activeSide === 'player') {
      audio.playButton();
      endPlayerTurn(state, handleGameEvent);
    }
    return;
  }

  if (key === 'r' || key === 'R') {
    e.preventDefault();
    startNewDuel(state.difficulty);
  }
});

// ---------------------------------------------------------------------------
// Crisp DPR Canvas Sizing & Main Animation Loop
// ---------------------------------------------------------------------------

function syncCanvasResolution() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(LOGICAL_W * dpr);
  const targetH = Math.round(LOGICAL_H * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', syncCanvasResolution);

function stepAndRender(timestamp) {
  if (!lastTimestamp) lastTimestamp = timestamp;
  const dt = Math.min(0.05, Math.max(0, (timestamp - lastTimestamp) / 1000));
  lastTimestamp = timestamp;

  if (!shotSettled) {
    animTime += dt;
    effects.update(dt, ui.hoveredHandUid, state.player.hand);

    // Paced AI turn execution
    if (state.phase === 'playing' && state.activeSide === 'ai' && !state.helpOpen) {
      state.aiWaitTimer -= dt;
      if (state.aiWaitTimer <= 0) {
        const continues = executeAiStep(state, handleGameEvent);
        if (continues) {
          state.aiWaitTimer = 0.72;
        }
      }
    }
  }

  syncCanvasResolution();
  renderFrame(ctx, state, effects, ui, animTime);
  requestAnimationFrame(stepAndRender);
}

// Boot synchronously so the very first painted frame is crisp & complete
initFromParams();
syncCanvasResolution();
renderFrame(ctx, state, effects, ui, animTime);
requestAnimationFrame(stepAndRender);
