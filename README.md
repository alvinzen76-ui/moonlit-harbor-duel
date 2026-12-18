# Moonlit Harbor Duel

![competition](https://make.fun/badge/best-card-game-20261218-0000.svg)
![rank](https://make.fun/badge/best-card-game-20261218-0000/alvinzen76-ui/moonlit-harbor-duel/rank.svg)
![reward](https://make.fun/badge/best-card-game-20261218-0000/alvinzen76-ui/moonlit-harbor-duel/reward.svg)

A zero-dependency HTML5 Canvas and WebAudio 4-suit tactical card duel set on a moonlit harbor pier against Captain Vesper. Built for the [make.fun Best Card Game bounty](https://make.fun/bounty/best-card-game-20261218-0000).

## How to Play

- **Goal**: Reduce Captain Vesper's life to `0` before your lantern fades (`24` life on **Calm Tide**, `28` life with fiercer AI on **Stormy Gale**).
- **Lantern Energy**: Start at `3` lanterns and gain `+1` max lantern each turn (up to `8`), drawing `1` card per turn (24-card deck across 4 suits: **Tide**, **Ember**, **Gale**, **Stone**).
- **Same-Suit Combo (`-1`)**: Playing any card reduces the cost of the next card of the **same suit** you play that turn by `1` lantern (down to `0`).
- **Combat & Keywords**:
  - **Guard**: Enemies must attack Guard units before hitting other units or your hero.
  - **Swift**: Can attack on the same turn it is played.
  - **Mend**: Heals your hero when played.
  - **Draw**: Draws a card when played.
  - **Blast**: Deals direct damage to the enemy hero on play.

### Controls

- **Mouse**: Click hand cards to play or aim spells; click a glowing ready creature, then an enemy unit or Captain Vesper's portrait to attack; right-click or click empty space to cancel.
- **Keyboard**: `1`–`7` play/select hand card · `Space` End Turn · `Enter` Start / Play Again · `R` Restart · `H` Help · `M` Mute · `Esc` Cancel / Close Help.

## How to Run

Requires Node 22+ (no install or build step):

```bash
node serve.ts
```

Then open [http://localhost:8080](http://localhost:8080) in your browser. Optional query parameters: `?seed=7` for deterministic shuffles and `?shot=cover|title|victory|defeat` for posed preview scenes.
