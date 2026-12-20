# Castle Explorer — Repository Agent Guidelines (`AGENTS.md`)

> **Project:** Castle Explorer — client-side Mobile-First PWA & Web **Idle Tycoon + Tactical Arena RPG** (`React 19 + TypeScript + Vite + Tailwind CSS v4 + Zustand + HTML5 Canvas 2D`), deployed as a static SPA on Cloudflare Workers (`https://castle-explorer.sparkslabs.workers.dev`).

---

## 1. Architecture & Directory Boundaries

Keep layer responsibilities strictly separated:

- `src/types/game.ts` — Canonical TypeScript interfaces for save data (`SaveDataV1`), gear, heroes, talents, sets, idle metrics, and combat state.
- `src/data/` — Pure static tables and progression curves (`balance.ts`, `heroes.ts`, `talents.ts`, `sets.ts`, `enemies.ts`, `castle.ts`, `potions.ts`, `skins.ts`, `dungeonZones.ts`). **No React, DOM, or store imports.**
- `src/engine/` — Pure headless progression & math (`items.ts`, `stats.ts`, `idle.ts`, `crafting.ts`, `castle.ts`, `save.ts`, `format.ts`, `audio.ts`).
- `src/engine/combat/` — Self-contained, deterministic 20 Hz headless combat simulator (`simulation.ts`, `skills.ts`, `ai.ts`, `spawner.ts`, `constants.ts`, `rng.ts`). **No React, DOM, or store dependencies.**
- `src/store/gameStore.ts` — Zustand state, actions, idle tick loop, and `localStorage` persistence.
- `src/canvas/` — HTML5 Canvas 2D rendering (`ArenaRenderer.ts`, `CelSprites.ts`, `SpellVfx.ts`). Visual rendering only—never embed gameplay balance or simulation mutations here.
- `src/ui/` — Mobile-first 5-tab React UI (`dungeon`, `party`, `inventory`, `forge`, `castle`, plus `combat`, `layout`, `shared`).
- `docs/` — Product & design docs (GDD). Note: when live mechanics evolve past early GDD notes (e.g., 75/100 mob wave totals, 7 stats, mixed flat/% trinkets, Infinite Dungeon Evolutions `+1..+∞`), **source code and tests are the ground truth**.

---

## 2. Product, Visual & UX Principles

### A. Hybrid Light UI + Dark Torchlit Dungeon Art
- **UI Chrome & Menus stay Light-Mode Cel-Shaded:** Warm parchment/ivory surfaces (`#F5EFE3` / `#FFFDF8`), crisp bold `#1E2436` ink outlines, hard offset cel shadows, and flat matte color zones. **Never convert the full app UI to dark mode** and **avoid glossy/reflective "mirror glare" gradients** on cards, buttons, bars, or SVGs.
- **Dark Torchlit Aesthetic belongs to Dungeon Artwork:** Every 10-floor wing (`Catacombs`, `Garrison`, `Arcane Spire`, `Blood Crypt`, `Obsidian Keep`, cycling `II, III...`) deepens the subterranean torchlit atmosphere across Home banners, Idle Diorama, and top-down Combat Arena floors with flickering firelight and medieval cardinal gates (N/S/E/W)—not circular portals.
- **Semantic Color Clarity:** Keep affordable resource chips clearly distinct from unaffordable red states (e.g., `Boss Essence` uses warm amber/gold when affordable).

### B. Mobile-First Density & Zero Layout Shifts (`375px–430px`)
- Design for thumb-friendly mobile viewports with **0px horizontal overflow** and no clipped/truncated titles.
- **Combat View:** Keep the fixed **4×3 Skill Bar** cleanly below the arena (never floating over the playfield) and render the **Boss HP Bar as a top overlay inside the arena wrapper** (`pointer-events-none absolute top-2 z-20`) so boss spawns/deaths never cause `ResizeObserver` canvas resizes.
- **Compact Tab Ergonomics:**
  - `Dungeon`: slim standalone GS progress bar; `Dungeon Depths` collapsible and collapsed by default.
  - `Party`: compact 1-row Hero summary + 5-column stat strip; `Overview | Talents | Skins` sub-tabs.
  - `Gear`: 2-column compact card grid, single-line icon-only filter bar, unified `Salvage` modal.
  - `Forge`: horizontal top selector bar (`Slot | Tier`) above one unified Craft panel; Set crafting lives directly inside the Master (`Legendary+`) tier.
- **100% English In-Game Copy:** Even when the user prompts in Spanish, all UI text, skills, talents, gear names, sets, buildings, and tooltips must be in English. When changing itemization or mechanic rules, update any matching UI badges/hints (`ForgeTab`, `GearCard`, `GearCompareModal`, `CombatResultModal`).

### C. Character Sprites, Proportions & Skins
- All `256×256` transparent RGBA hero sprites must share consistent **~5.5-head adult anime-fantasy proportions** (avoid chibi oversized heads) with boots grounded at `y=248/256`.
- When adding or editing Hero Skins (`Classic`, `Winterfest`, `Galactic Sci-Fi`), propagate uniformly across `HeroPortrait`, `IdleDioramaCanvas`, `ArenaRenderer` (including skin-themed projectiles/VFX), `PreBattleModal`, and `CombatResultModal`.
- Match chroma-key generation backdrops to avoid outfit colors (e.g., `#FF00FF` magenta for green/snow characters, `#00FF00` lime for blue/white Sci-Fi outfits).

---

## 3. Critical Gameplay & Engineering Invariants

### A. Balance Constant Lockstep
`src/engine/combat/constants.ts` intentionally keeps its own copy of enemy scaling constants and archetypes so the combat engine remains self-contained alongside `src/data/balance.ts` and `src/data/enemies.ts`.
- Whenever you modify `MOB_HP_*`, `MOB_ATK_*`, `ARMOR_K_*`, `BOSS_FLOOR_SWARM_SCALE`, `EVOLUTION_*`, or `ENEMY_ARCHETYPES`, **update both `src/data/*` and `src/engine/combat/constants.ts` in lockstep** and verify parity in `tests/core-engine.test.ts` and `tests/combat-engine.test.ts`.

### B. Asymptotic Scaling Parity (Floors 1–50 & Evolution `+∞`)
- Hero gear flat stats scale along `ITEM_STAT_GROWTH = 1.15^(effectiveFloor - 1)` (plus Evolution flat/pct bonuses).
- **Never introduce a divergent base exponent** on enemy ATK/HP that drifts away from `1.15` over 50+ floors. Model Floor 1–50 progression jumps (T3/T4 talents, Legendary/Mystic rarity, 3/3 sets) with **bounded/capped ramps** so Evolution `+1`, `+2`, ..., `+∞` remain balanced without collapsing or blowing up.
- Whenever tuning combat, items, talents, sets, or enemy scaling, validate **across the full progression curve**: Floors 1, 8, 10, 20, 30, 44, 50, and Evolution `+1` / `+2` with realistic player saves and active talents (never calibrate only on Floors 1–20 or zero-talent mocks).

### C. Itemization, Gear Score & Castle Economy
- **Archetype Purity:** All 3 slots (`weapon`, `armor`, `trinket`) roll strictly from `ARCHETYPE_STAT_POOLS[archetype]` with zero forbidden stats, zero duplicate `(stat, mode)` pairs (even at Mystic 5 affixes), and at least 1 primary stat guaranteed.
- **Slot Identity:**
  - `weapon`: `weaponDamage` implicit + mixed flat/pct affixes (60% flat / 40% pct).
  - `armor`: `baseArmor` implicit + mixed flat/pct affixes (60% flat / 40% pct).
  - `trinket`: no implicit + mixed flat/pct affixes (40% flat / 60% pct, elevated `%` roll range).
- **Gear Score (`GS`):** Affects Idle Clear Speed (`partyGS / gearReq`), UI difficulty/readiness indicators, sorting, and auto-salvage upgrade detection—**never** use `gearScore` directly in combat damage or mitigation formulas.
- **Castle & Set Progression:** All `Lv. 10+` Castle upgrades across all 4 buildings must require all 3 late-game materials (`Arcane Dust + Star Cores + Boss Essence`). Boss Set Materials drop strictly on matching Boss `×10` floors and only after that set's recipe is unlocked.

### D. Combat Simulation & Automation Defaults
- Fixed `20 Hz` deterministic stepping (`FIXED_STEP_SEC = 0.05`) driven exclusively by the seeded combat RNG (`src/engine/combat/rng.ts`)—never call `Math.random()` inside `src/engine/combat/`.
- Exact 180s spawn window (`75` enemies on Standard/Vanguard, `100` on Boss `×10` floors), followed by an unlimited cleanup phase with zero extra spawns; identical seeds must match across `1x` and `2x` speed.
- Keep **Auto-Ultimate ON (`autoUltimate: true`) by default** on new saves (Floor 1 starter parties wipe without ultimates), and ensure locked automation toggles (`autoPotion` before Alchemy Lv. 2) visibly show locked state rather than silently doing nothing.
- Keep backline Auto-Avoid active for ranged/caster/healer heroes (`Morgana`, `Sylva`, `Lyra`) and cap per-tick neighbor/threat scans in `ai.ts` and VFX particle counts (`<= 32` transient VFX, `<= 160` particles) so combat and Vitest sweeps stay fast.

### E. Save Data Compatibility
- Treat `SaveDataV1` (`src/engine/save.ts`) as live user state stored in `localStorage` and JSON exports.
- Any schema change must remain backwards-compatible via safe defaults/normalization in `src/engine/save.ts`—never break existing saves or silently drop player inventory/progression.

### F. Recurring UI Pitfalls to Avoid
- **Modal Stacking Contexts:** Never leave `transform` applied via `animation-fill-mode: forwards/both` or unnecessary `z-index` on scroll containers, as it traps `fixed z-50` modals behind the fixed header/bottom nav. Keep Combat overlay order strict: `Boss HP (z-20) < Pause (z-30) < Retreat (z-40)`.
- **Native `<details>` Clipping:** When animating `<details>`, ensure `[open]::details-content` uses `block-size: auto; overflow: visible` so multi-row grids aren't clipped.
- **HTML & Image Sizing:** Never nest `<button>` triggers inside `<button>` elements (use sibling wrappers for info popovers), and always set explicit container bounds (`object-contain`) on `<img>` artwork so `256×256` sprites don't distort cards.

---

## 4. Verification & Mandatory Auto-Deploy Workflow

Always verify and re-deploy after completing code, balance, asset, or UI changes:

```bash
# 1. Run full unit & headless combat test suite
pnpm test
# (In restricted sandboxes where pnpm's dep check fails, run binaries directly:)
./node_modules/.bin/vitest run

# 2. Strict TypeScript check (app + node configs)
pnpm run typecheck
# or: ./node_modules/.bin/tsc -p tsconfig.app.json --noEmit && ./node_modules/.bin/tsc -p tsconfig.node.json --noEmit

# 3. Production bundle build
pnpm run build
# or: ./node_modules/.bin/vite build

# 4. Re-deploy to Cloudflare Workers (MANDATORY after verified app changes)
./node_modules/.bin/cf deploy dist
# or: pnpm run deploy
```

- **Always Re-Deploy After Changes:** Whenever you ship verified changes to `src/`, `public/`, `index.html`, or build config, **automatically rebuild and re-deploy to Cloudflare Workers** (`cf deploy dist`) so the live game (`https://castle-explorer.sparkslabs.workers.dev`) stays current without requiring a separate prompt. (Skip deployment only for pure documentation edits such as `AGENTS.md` or `docs/` unless explicitly asked.)
- **Temporary Diagnostics:** Never leave ad-hoc balance/debug scripts inside the repository; place temporary scripts outside the repo or clean them up before completing a task.
