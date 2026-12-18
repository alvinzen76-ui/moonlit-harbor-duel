// Moonlit Harbor Duel — Card pool, suits, keywords, deterministic PRNG, and 24-card deck builder.

export const SUITS = {
  tide: {
    id: 'tide',
    name: 'Tide',
    color: '#2dd4bf',
    deep: '#0f4c5c',
    glow: 'rgba(45, 212, 191, 0.45)',
    tint: '#0d2b36',
    accent: '#99f6e4',
  },
  ember: {
    id: 'ember',
    name: 'Ember',
    color: '#fb923c',
    deep: '#7c2d12',
    glow: 'rgba(251, 146, 60, 0.48)',
    tint: '#32180e',
    accent: '#fed7aa',
  },
  gale: {
    id: 'gale',
    name: 'Gale',
    color: '#c084fc',
    deep: '#4c1d95',
    glow: 'rgba(192, 132, 252, 0.45)',
    tint: '#24143c',
    accent: '#e9d5ff',
  },
  stone: {
    id: 'stone',
    name: 'Stone',
    color: '#fbbf24',
    deep: '#78350f',
    glow: 'rgba(251, 191, 36, 0.45)',
    tint: '#2f210c',
    accent: '#fef08a',
  },
};

export const KEYWORDS = {
  Guard: 'Enemies must attack Guard units first.',
  Swift: 'Can attack the same turn it is played.',
  Mend: 'Heals your hero when played.',
  Draw: 'Draws a card when played.',
  Blast: 'Deals direct damage to the enemy hero on play.',
};

/**
 * 18 original cards across 4 suits:
 * - Tide (5): defensive healing, draw-friendly guard, and tidal board sweep
 * - Ember (5): fast strikers, direct Blast pressure, and burn spells
 * - Gale (4): swift tempo, card draw, and creature buffing
 * - Stone (4): sturdy anchors, hero armour, and high-health guardians
 */
export const CARD_POOL = [
  // ---- TIDE (Teal / Wave) ----
  {
    id: 'harbor_crab',
    name: 'Harbor Crab',
    suit: 'tide',
    type: 'creature',
    cost: 1,
    atk: 1,
    hp: 3,
    keywords: ['Guard'],
    art: 'crab',
    text: 'Guard',
  },
  {
    id: 'tide_sprite',
    name: 'Tidepool Sprite',
    suit: 'tide',
    type: 'creature',
    cost: 2,
    atk: 2,
    hp: 2,
    keywords: ['Mend'],
    mend: 2,
    art: 'sprite',
    text: 'Mend 2',
  },
  {
    id: 'moonwater_vial',
    name: 'Moonwater Vial',
    suit: 'tide',
    type: 'spell',
    cost: 2,
    target: 'none',
    heal: 5,
    art: 'vial',
    text: 'Heal your hero 5.',
  },
  {
    id: 'salt_wave',
    name: 'Salt-Spray Wave',
    suit: 'tide',
    type: 'spell',
    cost: 3,
    target: 'none',
    damageAllEnemyUnits: 2,
    art: 'wave',
    text: 'Deal 2 to all foe units.',
  },
  {
    id: 'kelp_warden',
    name: 'Kelp Warden',
    suit: 'tide',
    type: 'creature',
    cost: 5,
    atk: 4,
    hp: 6,
    keywords: ['Guard', 'Mend'],
    mend: 3,
    art: 'warden',
    text: 'Guard · Mend 3',
  },

  // ---- EMBER (Orange / Flame) ----
  {
    id: 'cinder_gull',
    name: 'Cinder Gull',
    suit: 'ember',
    type: 'creature',
    cost: 1,
    atk: 2,
    hp: 1,
    keywords: ['Swift'],
    art: 'gull',
    text: 'Swift',
  },
  {
    id: 'lantern_hound',
    name: 'Lantern Hound',
    suit: 'ember',
    type: 'creature',
    cost: 2,
    atk: 3,
    hp: 2,
    keywords: ['Blast'],
    blast: 1,
    art: 'hound',
    text: 'Blast 1',
  },
  {
    id: 'flare_shot',
    name: 'Flare Shot',
    suit: 'ember',
    type: 'spell',
    cost: 2,
    target: 'enemy',
    damage: 3,
    art: 'flare',
    text: 'Deal 3 to any enemy.',
  },
  {
    id: 'brazier_corsair',
    name: 'Brazier Corsair',
    suit: 'ember',
    type: 'creature',
    cost: 4,
    atk: 4,
    hp: 3,
    keywords: ['Swift'],
    art: 'corsair',
    text: 'Swift',
  },
  {
    id: 'brimstone_volley',
    name: 'Brimstone Volley',
    suit: 'ember',
    type: 'spell',
    cost: 5,
    target: 'enemy',
    damage: 5,
    art: 'volley',
    text: 'Deal 5 to any enemy.',
  },

  // ---- GALE (Violet / Swirl-Feather) ----
  {
    id: 'squall_tern',
    name: 'Squall Tern',
    suit: 'gale',
    type: 'creature',
    cost: 2,
    atk: 2,
    hp: 2,
    keywords: ['Swift'],
    art: 'tern',
    text: 'Swift',
  },
  {
    id: 'starlight_breeze',
    name: 'Starlight Breeze',
    suit: 'gale',
    type: 'spell',
    cost: 2,
    target: 'none',
    draw: 2,
    art: 'breeze',
    text: 'Draw 2 cards.',
  },
  {
    id: 'gale_charm',
    name: 'Gale-Silk Charm',
    suit: 'gale',
    type: 'spell',
    cost: 2,
    target: 'ally_creature',
    buffAtk: 2,
    buffHp: 2,
    art: 'charm',
    text: 'Give ally unit +2/+2.',
  },
  {
    id: 'zephyr_lookout',
    name: 'Zephyr Lookout',
    suit: 'gale',
    type: 'creature',
    cost: 3,
    atk: 3,
    hp: 3,
    keywords: ['Draw'],
    draw: 1,
    art: 'lookout',
    text: 'Draw 1',
  },

  // ---- STONE (Amber / Anchor) ----
  {
    id: 'pier_bollard',
    name: 'Pier Bollard',
    suit: 'stone',
    type: 'creature',
    cost: 2,
    atk: 1,
    hp: 5,
    keywords: ['Guard'],
    art: 'bollard',
    text: 'Guard',
  },
  {
    id: 'ironclad_ward',
    name: 'Ironclad Ward',
    suit: 'stone',
    type: 'spell',
    cost: 2,
    target: 'none',
    armour: 6,
    art: 'ward',
    text: 'Gain 6 Armour.',
  },
  {
    id: 'reef_golem',
    name: 'Reef Golem',
    suit: 'stone',
    type: 'creature',
    cost: 4,
    atk: 3,
    hp: 6,
    keywords: ['Guard'],
    art: 'golem',
    text: 'Guard',
  },
  {
    id: 'beacon_titan',
    name: 'Beacon Titan',
    suit: 'stone',
    type: 'creature',
    cost: 6,
    atk: 6,
    hp: 6,
    keywords: ['Blast'],
    blast: 2,
    art: 'titan',
    text: 'Blast 2',
  },
];

export const CARD_BY_ID = Object.fromEntries(CARD_POOL.map((card) => [card.id, card]));

// Extra 6 copies (yielding exactly 6 cards per suit -> 24-card deck).
const EXTRA_DECK_IDS = [
  'tide_sprite',
  'lantern_hound',
  'squall_tern',
  'zephyr_lookout',
  'pier_bollard',
  'reef_golem',
];

/** Deterministic Mulberry32 PRNG for reproducible ?seed=N shuffles and shot poses. */
export function createRng(seed) {
  let s = (Number(seed) >>> 0) || 0x13579bdf;
  return function nextRandom() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nextInstanceUid = 1;

export function resetCardUidCounter() {
  nextInstanceUid = 1;
}

/** Instantiate a playable card copy from a template id. */
export function makeCardInstance(cardId, owner) {
  const def = CARD_BY_ID[cardId];
  if (!def) throw new Error(`Unknown card id: ${cardId}`);
  return {
    uid: `${owner}_${nextInstanceUid++}`,
    id: def.id,
    owner,
    name: def.name,
    suit: def.suit,
    type: def.type,
    cost: def.cost,
    baseAtk: def.atk ?? 0,
    baseHp: def.hp ?? 0,
    atk: def.atk ?? 0,
    hp: def.hp ?? 0,
    maxHp: def.hp ?? 0,
    keywords: def.keywords ? [...def.keywords] : [],
    target: def.target ?? 'none',
    mend: def.mend ?? 0,
    draw: def.draw ?? 0,
    blast: def.blast ?? 0,
    heal: def.heal ?? 0,
    damage: def.damage ?? 0,
    damageAllEnemyUnits: def.damageAllEnemyUnits ?? 0,
    armour: def.armour ?? 0,
    buffAtk: def.buffAtk ?? 0,
    buffHp: def.buffHp ?? 0,
    art: def.art,
    text: def.text,
    canAttack: false,
    attackedThisTurn: false,
    buffed: false,
  };
}

/** Build and Fisher-Yates shuffle a 24-card deck (6 per suit). */
export function buildDeck(owner, rng) {
  const ids = [...CARD_POOL.map((c) => c.id), ...EXTRA_DECK_IDS];
  const deck = ids.map((id) => makeCardInstance(id, owner));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function hasKeyword(unit, keyword) {
  return Boolean(unit && unit.keywords && unit.keywords.includes(keyword));
}
