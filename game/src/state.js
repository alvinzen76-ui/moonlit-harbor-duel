// Moonlit Harbor Duel — Core duel state, turn flow, combo discounts, combat, and Captain Vesper AI.

import { buildDeck, createRng, hasKeyword, resetCardUidCounter } from './cards.js';

export const MAX_HAND = 7;
export const MAX_BOARD = 5;
export const START_LIFE = 24;
export const STORMY_BONUS_LIFE = 4;
export const START_ENERGY = 3;
export const MAX_ENERGY = 8;
export const OPENING_HAND = 5;
export const FATIGUE_DAMAGE = 2;

export function otherSide(side) {
  return side === 'player' ? 'ai' : 'player';
}

function createHeroState(side, maxLife, deck) {
  return {
    side,
    name: side === 'player' ? 'Lantern-Keeper' : 'Capt. Vesper',
    life: maxLife,
    maxLife,
    armour: 0,
    energy: START_ENERGY,
    maxEnergy: START_ENERGY,
    deck,
    hand: [],
    board: [],
    discard: [],
    cardsPlayed: 0,
  };
}

/**
 * Create a fresh playable game state.
 * `phase`: 'title' | 'playing' | 'victory' | 'defeat'
 */
export function createGameState({
  difficulty = 'calm',
  seed = 20261218,
  phase = 'title',
} = {}) {
  resetCardUidCounter();
  const rng = createRng(seed);
  const aiLife = difficulty === 'stormy' ? START_LIFE + STORMY_BONUS_LIFE : START_LIFE;

  const state = {
    phase,
    difficulty,
    seed,
    rng,
    turn: 1,
    activeSide: 'player',
    lastSuitPlayed: null,
    player: createHeroState('player', START_LIFE, buildDeck('player', rng)),
    ai: createHeroState('ai', aiLife, buildDeck('ai', rng)),
    logText: 'A lantern flares on the moonlit pier.',
    helpOpen: false,
    // Interactive targeting state for player UI
    pendingSpellUid: null,
    selectedAttackerUid: null,
    aiWaitTimer: 0,
  };

  // Deal opening hands (5 each)
  for (let i = 0; i < OPENING_HAND; i++) {
    drawOneSilent(state.player);
    drawOneSilent(state.ai);
  }

  return state;
}

function drawOneSilent(actor) {
  if (actor.deck.length === 0) return null;
  const card = actor.deck.pop();
  if (actor.hand.length < MAX_HAND) {
    actor.hand.push(card);
    return card;
  }
  actor.discard.push(card);
  return null;
}

export function getEffectiveCost(state, card, side = state.activeSide) {
  if (!card) return 0;
  if (state.activeSide === side && state.lastSuitPlayed && card.suit === state.lastSuitPlayed) {
    return Math.max(0, card.cost - 1);
  }
  return card.cost;
}

export function isComboDiscounted(state, card, side = state.activeSide) {
  return Boolean(
    card &&
    state.activeSide === side &&
    state.lastSuitPlayed &&
    card.suit === state.lastSuitPlayed &&
    card.cost > 0,
  );
}

/** Draw `count` cards for `side`, applying fatigue damage if deck is empty. */
export function drawCards(state, side, count, emit = () => {}) {
  const actor = state[side];
  for (let i = 0; i < count; i++) {
    if (actor.deck.length === 0) {
      applyHeroDamage(state, side, FATIGUE_DAMAGE, emit, 'Mist Fatigue');
      state.logText = `${actor.name} suffers ${FATIGUE_DAMAGE} mist fatigue!`;
      if (checkGameOver(state, emit)) return;
      continue;
    }
    const card = actor.deck.pop();
    if (actor.hand.length >= MAX_HAND) {
      actor.discard.push(card);
      emit({ type: 'toast', text: `${actor.name}'s hand full — discarded ${card.name}` });
      continue;
    }
    actor.hand.push(card);
    emit({ type: 'draw', side, card, handIndex: actor.hand.length - 1 });
  }
}

export function canPlayCard(state, side, card) {
  if (state.phase !== 'playing' || state.activeSide !== side || !card) {
    return { ok: false, reason: 'Not your turn' };
  }
  const actor = state[side];
  const cost = getEffectiveCost(state, card, side);
  if (actor.energy < cost) {
    return { ok: false, reason: `Need ${cost} lanterns` };
  }
  if (card.type === 'creature' && actor.board.length >= MAX_BOARD) {
    return { ok: false, reason: 'Board full (max 5 units)' };
  }
  if (card.type === 'spell' && card.target === 'ally_creature' && actor.board.length === 0) {
    return { ok: false, reason: 'No ally unit to buff' };
  }
  return { ok: true, cost };
}

export function applyHeroDamage(state, targetSide, amount, emit = () => {}, sourceLabel = '') {
  if (amount <= 0) return 0;
  const hero = state[targetSide];
  let remaining = amount;
  let absorbed = 0;
  if (hero.armour > 0) {
    absorbed = Math.min(hero.armour, remaining);
    hero.armour -= absorbed;
    remaining -= absorbed;
  }
  hero.life -= remaining;
  emit({
    type: 'damage_hero',
    side: targetSide,
    amount,
    lifeLost: remaining,
    absorbed,
    sourceLabel,
  });
  return amount;
}

export function applyHeroHeal(state, targetSide, amount, emit = () => {}) {
  if (amount <= 0) return 0;
  const hero = state[targetSide];
  const before = hero.life;
  hero.life = Math.min(hero.maxLife, hero.life + amount);
  const healed = hero.life - before;
  emit({ type: 'heal_hero', side: targetSide, amount: healed > 0 ? healed : amount, actual: healed });
  return healed;
}

function cleanupDeadUnits(state, emit) {
  for (const side of ['player', 'ai']) {
    const actor = state[side];
    const survivors = [];
    for (let i = 0; i < actor.board.length; i++) {
      const unit = actor.board[i];
      if (unit.hp <= 0) {
        actor.discard.push(unit);
        emit({ type: 'unit_died', side, unit, boardIndex: i });
      } else {
        survivors.push(unit);
      }
    }
    actor.board = survivors;
  }
}

export function checkGameOver(state, emit = () => {}) {
  if (state.phase !== 'playing') return true;
  if (state.ai.life <= 0) {
    state.ai.life = Math.max(0, state.ai.life);
    state.phase = 'victory';
    state.pendingSpellUid = null;
    state.selectedAttackerUid = null;
    state.logText = 'Captain Vesper retreats into the harbor fog!';
    emit({ type: 'victory' });
    return true;
  }
  if (state.player.life <= 0) {
    state.player.life = Math.max(0, state.player.life);
    state.phase = 'defeat';
    state.pendingSpellUid = null;
    state.selectedAttackerUid = null;
    state.logText = 'Your lantern fades beneath the tide.';
    emit({ type: 'defeat' });
    return true;
  }
  return false;
}

/**
 * Play a card from `side`'s hand.
 * For targeted spells, pass `target = { kind: 'hero', side } | { kind: 'unit', side, uid }`.
 */
export function playCard(state, side, cardUid, target = null, emit = () => {}) {
  const actor = state[side];
  const foeSide = otherSide(side);
  const foe = state[foeSide];
  const handIdx = actor.hand.findIndex((c) => c.uid === cardUid);
  if (handIdx < 0) return false;

  const card = actor.hand[handIdx];
  const check = canPlayCard(state, side, card);
  if (!check.ok) {
    emit({ type: 'toast', text: check.reason });
    return false;
  }

  // Validate target for targeted spells
  if (card.type === 'spell' && card.target === 'enemy') {
    if (!target) return false;
    if (target.kind === 'unit') {
      if (!foe.board.some((u) => u.uid === target.uid)) return false;
    } else if (target.kind !== 'hero' || target.side !== foeSide) {
      return false;
    }
  }
  if (card.type === 'spell' && card.target === 'ally_creature') {
    if (!target || target.kind !== 'unit' || !actor.board.some((u) => u.uid === target.uid)) {
      return false;
    }
  }

  const wasCombo = isComboDiscounted(state, card, side);
  actor.energy -= check.cost;
  actor.hand.splice(handIdx, 1);
  actor.cardsPlayed += 1;
  state.lastSuitPlayed = card.suit;
  state.pendingSpellUid = null;
  state.selectedAttackerUid = null;

  if (card.type === 'creature') {
    card.canAttack = hasKeyword(card, 'Swift');
    card.attackedThisTurn = false;
    actor.board.push(card);
    const boardIndex = actor.board.length - 1;
    state.logText = `${actor.name} played ${card.name}${wasCombo ? ' (Combo -1!)' : ''}.`;
    emit({
      type: 'play_card',
      side,
      card,
      handIndex: handIdx,
      boardIndex,
      wasCombo,
      costPaid: check.cost,
    });

    if (card.mend > 0) {
      applyHeroHeal(state, side, card.mend, emit);
    }
    if (card.draw > 0) {
      drawCards(state, side, card.draw, emit);
    }
    if (card.blast > 0) {
      applyHeroDamage(state, foeSide, card.blast, emit, card.name);
      emit({ type: 'blast', fromSide: side, toSide: foeSide, boardIndex, suit: card.suit });
    }
  } else {
    // Spell resolves immediately and enters discard
    actor.discard.push(card);
    state.logText = `${actor.name} cast ${card.name}${wasCombo ? ' (Combo -1!)' : ''}.`;
    emit({
      type: 'play_card',
      side,
      card,
      handIndex: handIdx,
      target,
      wasCombo,
      costPaid: check.cost,
    });

    if (card.heal > 0) {
      applyHeroHeal(state, side, card.heal, emit);
    }
    if (card.armour > 0) {
      actor.armour += card.armour;
      emit({ type: 'armour', side, amount: card.armour });
    }
    if (card.draw > 0) {
      drawCards(state, side, card.draw, emit);
    }
    if (card.damageAllEnemyUnits > 0) {
      for (let i = 0; i < foe.board.length; i++) {
        const unit = foe.board[i];
        unit.hp -= card.damageAllEnemyUnits;
        emit({
          type: 'damage_unit',
          side: foeSide,
          unit,
          boardIndex: i,
          amount: card.damageAllEnemyUnits,
          suit: card.suit,
        });
      }
      cleanupDeadUnits(state, emit);
    }
    if (card.damage > 0 && target) {
      if (target.kind === 'hero') {
        applyHeroDamage(state, foeSide, card.damage, emit, card.name);
      } else {
        const idx = foe.board.findIndex((u) => u.uid === target.uid);
        if (idx >= 0) {
          const unit = foe.board[idx];
          unit.hp -= card.damage;
          emit({
            type: 'damage_unit',
            side: foeSide,
            unit,
            boardIndex: idx,
            amount: card.damage,
            suit: card.suit,
          });
          cleanupDeadUnits(state, emit);
        }
      }
    }
    if ((card.buffAtk > 0 || card.buffHp > 0) && target && target.kind === 'unit') {
      const idx = actor.board.findIndex((u) => u.uid === target.uid);
      if (idx >= 0) {
        const unit = actor.board[idx];
        unit.atk += card.buffAtk;
        unit.hp += card.buffHp;
        unit.maxHp += card.buffHp;
        unit.buffed = true;
        emit({
          type: 'buff_unit',
          side,
          unit,
          boardIndex: idx,
          buffAtk: card.buffAtk,
          buffHp: card.buffHp,
        });
      }
    }
  }

  checkGameOver(state, emit);
  return true;
}

export function getValidAttackTargets(state, attackerSide) {
  const foeSide = otherSide(attackerSide);
  const foe = state[foeSide];
  const guards = foe.board.filter((u) => hasKeyword(u, 'Guard'));
  if (guards.length > 0) {
    return {
      mustHitGuard: true,
      heroAllowed: false,
      unitUids: new Set(guards.map((u) => u.uid)),
    };
  }
  return {
    mustHitGuard: false,
    heroAllowed: true,
    unitUids: new Set(foe.board.map((u) => u.uid)),
  };
}

export function resolveAttack(state, attackerSide, attackerUid, target, emit = () => {}) {
  if (state.phase !== 'playing' || state.activeSide !== attackerSide) return false;
  const actor = state[attackerSide];
  const foeSide = otherSide(attackerSide);
  const foe = state[foeSide];

  const atkIdx = actor.board.findIndex((u) => u.uid === attackerUid);
  if (atkIdx < 0) return false;
  const attacker = actor.board[atkIdx];
  if (!attacker.canAttack || attacker.attackedThisTurn || attacker.atk <= 0) return false;

  const valid = getValidAttackTargets(state, attackerSide);
  if (target.kind === 'hero') {
    if (!valid.heroAllowed || target.side !== foeSide) {
      emit({ type: 'toast', text: 'Must attack Guard unit first!' });
      return false;
    }
  } else if (target.kind === 'unit') {
    if (!valid.unitUids.has(target.uid)) {
      emit({ type: 'toast', text: 'Must attack Guard unit first!' });
      return false;
    }
  } else {
    return false;
  }

  attacker.canAttack = false;
  attacker.attackedThisTurn = true;
  state.selectedAttackerUid = null;

  if (target.kind === 'hero') {
    emit({
      type: 'attack',
      attackerSide,
      attackerUid: attacker.uid,
      attackerIndex: atkIdx,
      target: { kind: 'hero', side: foeSide },
    });
    state.logText = `${attacker.name} strikes ${foe.name} for ${attacker.atk}!`;
    applyHeroDamage(state, foeSide, attacker.atk, emit, attacker.name);
  } else {
    const defIdx = foe.board.findIndex((u) => u.uid === target.uid);
    if (defIdx < 0) return false;
    const defender = foe.board[defIdx];
    emit({
      type: 'attack',
      attackerSide,
      attackerUid: attacker.uid,
      attackerIndex: atkIdx,
      target: { kind: 'unit', side: foeSide, uid: defender.uid, boardIndex: defIdx },
    });
    defender.hp -= attacker.atk;
    attacker.hp -= defender.atk;
    state.logText = `${attacker.name} clashes with ${defender.name}.`;
    emit({
      type: 'damage_unit',
      side: foeSide,
      unit: defender,
      boardIndex: defIdx,
      amount: attacker.atk,
      suit: attacker.suit,
    });
    if (defender.atk > 0) {
      emit({
        type: 'damage_unit',
        side: attackerSide,
        unit: attacker,
        boardIndex: atkIdx,
        amount: defender.atk,
        suit: defender.suit,
      });
    }
    cleanupDeadUnits(state, emit);
  }

  checkGameOver(state, emit);
  return true;
}

/** Begin the next side's turn: increment lanterns up to 8, refill, reset combo, ready units, draw 1. */
export function startTurn(state, side, emit = () => {}) {
  if (state.phase !== 'playing') return;
  state.activeSide = side;
  state.lastSuitPlayed = null;
  state.pendingSpellUid = null;
  state.selectedAttackerUid = null;

  if (side === 'player') {
    state.turn += 1;
    state.player.maxEnergy = Math.min(MAX_ENERGY, state.player.maxEnergy + 1);
    state.player.energy = state.player.maxEnergy;
    for (const unit of state.player.board) {
      unit.canAttack = true;
      unit.attackedThisTurn = false;
    }
    state.logText = `Your turn (${state.player.energy} lanterns).`;
    emit({ type: 'turn_start', side: 'player', turn: state.turn });
    drawCards(state, 'player', 1, emit);
  } else {
    // Vesper's turn 1 stays at START_ENERGY (3), then +1 each subsequent turn up to MAX_ENERGY
    if (state.turn > 1) {
      state.ai.maxEnergy = Math.min(MAX_ENERGY, state.ai.maxEnergy + 1);
    }
    state.ai.energy = state.ai.maxEnergy;
    for (const unit of state.ai.board) {
      unit.canAttack = true;
      unit.attackedThisTurn = false;
    }
    state.logText = `Captain Vesper's turn (${state.ai.energy} lanterns).`;
    emit({ type: 'turn_start', side: 'ai', turn: state.turn });
    drawCards(state, 'ai', 1, emit);
    state.aiWaitTimer = 0.65;
  }
}

export function endPlayerTurn(state, emit = () => {}) {
  if (state.phase !== 'playing' || state.activeSide !== 'player') return false;
  startTurn(state, 'ai', emit);
  return true;
}

export function hasAnyPlayerAction(state) {
  if (state.phase !== 'playing' || state.activeSide !== 'player') return false;
  if (state.player.board.some((u) => u.canAttack && !u.attackedThisTurn && u.atk > 0)) return true;
  return state.player.hand.some((c) => canPlayCard(state, 'player', c).ok);
}

// ---------------------------------------------------------------------------
// Captain Vesper AI Planner (Calm vs Stormy)
// ---------------------------------------------------------------------------

function boardPower(board) {
  let score = 0;
  for (const u of board) {
    score += u.atk * 1.4 + u.hp * 0.8 + (hasKeyword(u, 'Guard') ? 1.8 : 0);
  }
  return score;
}

function unitThreatScore(unit) {
  return (
    unit.atk * 2.4 +
    unit.hp * 0.7 +
    (hasKeyword(unit, 'Guard') ? 2.5 : 0) +
    (hasKeyword(unit, 'Swift') ? 0.6 : 0)
  );
}

/** Pick best target and heuristic value for playing a single card as AI. */
function evaluateAiCardPlay(state, card, effectiveCost, isStormy) {
  const ai = state.ai;
  const player = state.player;
  const aiPower = boardPower(ai.board);
  const playerPower = boardPower(player.board);
  const behind = playerPower > aiPower + 1.5;
  const lowLife = ai.life <= (isStormy ? 15 : 11);
  const missingLife = ai.maxLife - ai.life;
  const playerEffectiveHp = player.life + player.armour;

  let score = 0;
  let target = null;

  if (card.type === 'creature') {
    if (ai.board.length >= MAX_BOARD) return { score: -999, target: null };
    score = card.atk * 1.9 + card.hp * 1.25;
    if (hasKeyword(card, 'Guard')) {
      score += behind || lowLife ? 6.5 : 2.6;
    }
    if (hasKeyword(card, 'Swift')) {
      score += 2.2;
      // Extra push when swift damage threatens player lethal
      if (!player.board.some((u) => hasKeyword(u, 'Guard')) && card.atk >= playerEffectiveHp) {
        score += 30;
      }
    }
    if (card.mend > 0) {
      const usefulHeal = Math.min(missingLife, card.mend);
      score += usefulHeal * (lowLife ? 2.6 : 1.0);
    }
    if (card.draw > 0) {
      score += ai.hand.length <= 4 ? 3.8 : 1.8;
    }
    if (card.blast > 0) {
      score += card.blast * 1.7 + (card.blast >= playerEffectiveHp ? 40 : 0);
    }
    // Slight preference to deploy higher-impact curve plays
    score += effectiveCost * 0.35;
  } else {
    // Spells
    if (card.heal > 0) {
      if (missingLife <= 1) return { score: -5, target: null };
      const usefulHeal = Math.min(missingLife, card.heal);
      score = usefulHeal * (lowLife ? 3.2 : 1.35) - (missingLife < 3 ? 2.5 : 0);
    } else if (card.armour > 0) {
      score = card.armour * (lowLife || behind ? 1.9 : 1.05);
    } else if (card.draw > 0) {
      if (ai.hand.length >= MAX_HAND - 1 || ai.deck.length === 0) return { score: -5, target: null };
      score = (ai.hand.length <= 3 ? 7.5 : 4.2) + (ai.energy - effectiveCost >= 2 ? 2.0 : 0);
    } else if (card.damageAllEnemyUnits > 0) {
      if (player.board.length === 0) return { score: -10, target: null };
      let totalDmg = 0;
      let kills = 0;
      for (const u of player.board) {
        totalDmg += Math.min(u.hp, card.damageAllEnemyUnits);
        if (u.hp <= card.damageAllEnemyUnits) kills += 1;
      }
      score = totalDmg * 1.9 + kills * 4.8;
      if (player.board.length === 1 && kills === 0) score -= 4;
    } else if (card.target === 'enemy' && card.damage > 0) {
      // Check face lethal first
      if (card.damage >= playerEffectiveHp) {
        return { score: 80, target: { kind: 'hero', side: 'player' } };
      }
      let bestUnitScore = -999;
      let bestUnit = null;
      for (const u of player.board) {
        let uScore = unitThreatScore(u);
        if (u.hp <= card.damage) {
          // Clean kill bonus, penalize heavy overkill on Stormy
          const overkill = card.damage - u.hp;
          uScore += 6.5 - (isStormy ? overkill * 0.9 : overkill * 0.25);
        } else if (isStormy) {
          // Soften big Guard if our ready units can finish it
          const readyAtk = ai.board
            .filter((a) => a.canAttack && !a.attackedThisTurn)
            .reduce((sum, a) => sum + a.atk, 0);
          if (hasKeyword(u, 'Guard') && u.hp - card.damage <= readyAtk) {
            uScore += 3.5;
          } else {
            uScore -= 2.2;
          }
        }
        if (uScore > bestUnitScore) {
          bestUnitScore = uScore;
          bestUnit = u;
        }
      }
      const faceScore = card.damage * (playerEffectiveHp <= 9 ? 2.6 : 1.15);
      if (bestUnit && bestUnitScore >= faceScore) {
        score = bestUnitScore;
        target = { kind: 'unit', side: 'player', uid: bestUnit.uid };
      } else {
        score = faceScore;
        target = { kind: 'hero', side: 'player' };
      }
    } else if (card.target === 'ally_creature') {
      if (ai.board.length === 0) return { score: -999, target: null };
      let bestAlly = null;
      let bestScore = -999;
      for (const u of ai.board) {
        const s =
          5.0 +
          (u.canAttack && !u.attackedThisTurn ? 3.5 : 0.8) +
          (hasKeyword(u, 'Guard') ? 2.4 : 0) +
          u.atk * 0.4;
        if (s > bestScore) {
          bestScore = s;
          bestAlly = u;
        }
      }
      score = bestScore;
      target = { kind: 'unit', side: 'ai', uid: bestAlly.uid };
    }
  }

  return { score, target };
}

/**
 * Decide the next single discrete action for Captain Vesper so the UI can pace each step visibly.
 * Returns:
 *   { type: 'play', cardUid, target }
 *   | { type: 'attack', attackerUid, target }
 *   | { type: 'end_turn' }
 */
export function chooseNextAiAction(state) {
  if (state.phase !== 'playing' || state.activeSide !== 'ai') return null;

  const isStormy = state.difficulty === 'stormy';
  const ai = state.ai;
  const player = state.player;
  const playerEffectiveHp = player.life + player.armour;
  const playerGuards = player.board.filter((u) => hasKeyword(u, 'Guard'));

  // 1. Check immediate attack lethal (when no Guards block face)
  const readyAttackers = ai.board.filter((u) => u.canAttack && !u.attackedThisTurn && u.atk > 0);
  const totalReadyAtk = readyAttackers.reduce((sum, u) => sum + u.atk, 0);
  if (playerGuards.length === 0 && totalReadyAtk >= playerEffectiveHp && readyAttackers.length > 0) {
    return {
      type: 'attack',
      attackerUid: readyAttackers[0].uid,
      target: { kind: 'hero', side: 'player' },
    };
  }

  // 2. Evaluate playable cards (with same-suit Combo -1 sequencing awareness)
  let bestPlay = null;
  for (const card of ai.hand) {
    const check = canPlayCard(state, 'ai', card);
    if (!check.ok) continue;

    const evalOne = evaluateAiCardPlay(state, card, check.cost, isStormy);
    if (evalOne.score < 2.2) continue;

    let totalScore = evalOne.score;
    // Reward taking an active Combo -1 discount right now
    if (isComboDiscounted(state, card, 'ai')) {
      totalScore += isStormy ? 4.2 : 2.8;
    }

    // Combo lookahead: if playing this card unlocks a discounted same-suit follow-up this turn
    const remEnergy = ai.energy - check.cost;
    const remBoard = ai.board.length + (card.type === 'creature' ? 1 : 0);
    for (const follow of ai.hand) {
      if (follow.uid === card.uid || follow.suit !== card.suit) continue;
      if (follow.type === 'creature' && remBoard >= MAX_BOARD) continue;
      if (follow.type === 'spell' && follow.target === 'ally_creature' && remBoard === 0) continue;
      const followCost = Math.max(0, follow.cost - 1);
      if (followCost <= remEnergy) {
        const bonus = isStormy ? 4.6 : 2.6;
        // Extra reward if the combo discount is specifically what makes both affordable
        const neededDiscount = check.cost + follow.cost > ai.energy;
        totalScore += bonus + (neededDiscount ? 2.5 : 0);
        // Prefer casting Draw or cheaper setup card first in a combo chain
        if (card.draw > 0) totalScore += 2.2;
        if (card.cost < follow.cost) totalScore += 1.2;
        break;
      }
    }

    if (!bestPlay || totalScore > bestPlay.score) {
      bestPlay = { cardUid: card.uid, target: evalOne.target, score: totalScore };
    }
  }

  if (bestPlay) {
    return { type: 'play', cardUid: bestPlay.cardUid, target: bestPlay.target };
  }

  // 3. Evaluate creature attacks
  if (readyAttackers.length > 0) {
    const valid = getValidAttackTargets(state, 'ai');

    // Case A: Must clear player Guard units first
    if (valid.mustHitGuard) {
      let bestMove = null;
      for (const atk of readyAttackers) {
        for (const g of playerGuards) {
          let moveScore = 0;
          const killsGuard = atk.atk >= g.hp;
          const survives = g.atk < atk.hp;
          if (killsGuard && survives) {
            // Free kill on Guard — prefer weakest attacker that succeeds
            moveScore = 50 + unitThreatScore(g) - atk.atk * 1.2;
          } else if (killsGuard) {
            moveScore = 25 + unitThreatScore(g) - unitThreatScore(atk) * 0.7;
          } else if (survives) {
            moveScore = 14 + atk.atk - g.atk * 0.5;
          } else {
            // Chip weakest Guard so another unit can finish it
            moveScore = 6 + atk.atk * 0.6 - g.hp * 0.4;
          }
          if (!bestMove || moveScore > bestMove.score) {
            bestMove = {
              attackerUid: atk.uid,
              target: { kind: 'unit', side: 'player', uid: g.uid },
              score: moveScore,
            };
          }
        }
      }
      if (bestMove) {
        return { type: 'attack', attackerUid: bestMove.attackerUid, target: bestMove.target };
      }
    }

    // Case B: No Guards — free kills first, smart defensive trades on Stormy, else race face
    const incomingThreat = player.board.reduce((sum, u) => sum + u.atk, 0);
    const inDanger = incomingThreat >= ai.life + ai.armour - (isStormy ? 4 : 1);

    let bestTrade = null;
    for (const atk of readyAttackers) {
      for (const foeUnit of player.board) {
        const killsFoe = atk.atk >= foeUnit.hp;
        const survives = foeUnit.atk < atk.hp;
        if (killsFoe && survives) {
          // Always take free kills!
          const score = 40 + unitThreatScore(foeUnit) - atk.atk * 0.8;
          if (!bestTrade || score > bestTrade.score) {
            bestTrade = {
              attackerUid: atk.uid,
              target: { kind: 'unit', side: 'player', uid: foeUnit.uid },
              score,
            };
          }
        } else if (killsFoe && (inDanger || (isStormy && foeUnit.atk >= atk.atk + 1))) {
          // Trade up into a dangerous threat when pressured or on Stormy
          const score = 20 + unitThreatScore(foeUnit) - unitThreatScore(atk);
          if (score > (inDanger ? 10 : 18) && (!bestTrade || score > bestTrade.score)) {
            bestTrade = {
              attackerUid: atk.uid,
              target: { kind: 'unit', side: 'player', uid: foeUnit.uid },
              score,
            };
          }
        }
      }
    }

    if (bestTrade) {
      return { type: 'attack', attackerUid: bestTrade.attackerUid, target: bestTrade.target };
    }

    // Otherwise race player hero with highest-attack ready unit
    const striker = [...readyAttackers].sort((a, b) => b.atk - a.atk)[0];
    return {
      type: 'attack',
      attackerUid: striker.uid,
      target: { kind: 'hero', side: 'player' },
    };
  }

  return { type: 'end_turn' };
}

/** Execute one AI decision step and return whether the AI turn continues. */
export function executeAiStep(state, emit = () => {}) {
  const action = chooseNextAiAction(state);
  if (!action) return false;
  if (action.type === 'play') {
    playCard(state, 'ai', action.cardUid, action.target, emit);
    return state.phase === 'playing' && state.activeSide === 'ai';
  }
  if (action.type === 'attack') {
    resolveAttack(state, 'ai', action.attackerUid, action.target, emit);
    return state.phase === 'playing' && state.activeSide === 'ai';
  }
  startTurn(state, 'player', emit);
  return false;
}
