# 02b — Complete Talent Trees & Hero Kits Spec (English Game Copy)

> Companion specification to [02-heroes-and-combat.md](./02-heroes-and-combat.md).  
> **Language Rule:** All in-game UI labels, hero names, skill names, talent names, descriptions, status effects, sets, materials, and tooltips in **Castle Explorer** are in **English**. Every name and description below is implementation-ready for `src/data/heroes.ts`, `src/data/talents.ts`, and `src/engine/combat/skills.ts`.

---

## 1. Talent Tree Structure (Compact WoW-Style)

- **MVP Budget:** **`10 Talent Points`** shared across all 5 heroes (`5` from Floor Milestones + `5` from Barracks upgrades; see [05-tycoon-and-progression.md](./05-tycoon-and-progression.md)).
- **Exclusivity:** Each hero has **Branch A** and **Branch B**. **Only one branch can be active at a time** (free respec outside combat).
- **Meaningful Choices Inside a Branch:** Each branch has **12 total ranks** across **4 Tiers**. With 10 points, players reach the **Tier 4 Capstone** while choosing which 2 ranks to skip in Tier 1 / Tier 3 based on gear and floor mechanics.

```text
Tier 1 (req: 0 pts)    [ Node 1A (0/3) ]      [ Node 1B (0/3) ]     (up to 6 pts)
                               │                      │
Tier 2 (req: 3 pts)    [ Node 2 — Branch Skill (0/1) ]              (1 pt)
                               │
Tier 3 (req: 4 pts)    [ Node 3A (0/2) ]      [ Node 3B (0/2) ]     (up to 4 pts)
                               │                      │
Tier 4 (req: 8 pts)        [ Node 4 — CAPSTONE (0/1) ]              (1 pt)
```

---

## 2. Combat Status Effects & Stacking Rules

| Status Effect | Simulation Behavior | Stacking |
| :--- | :--- | :--- |
| **Taunt** | Forces the enemy to target the caster for `X s`. | Refreshes duration |
| **Shield** | Absorbs incoming damage before HP for `X s`. | Stacks up to `50% Max HP` cap |
| **HoT** | Heals `X` every `1 s` over the duration. | Per source (refreshes) |
| **Armor Shred** | Reduces enemy effective `Armor` by `-X%`. | Highest active `%` |
| **Vulnerability** | Increases damage taken by the enemy from all party members by `+X%`. | Highest active `%` (up to `+35%` across distinct sources) |
| **Slow** | Reduces enemy movement speed by `-X%` (`60%` effectiveness on Bosses). | Highest active `%` |
| **Bleed** | Physical damage over time every `1 s`. | Up to `2 stacks` |
| **Burn** | Magical damage over time every `1 s` (triggers *Cataclysm* / *Arcane Ash* detonations). | Refreshes duration (keeps highest tick) |
| **Leech** | Heals attacker for `%` of damage dealt. | Additive |
| **Party Aura / Buff** | Boosts `Attack Damage`, `Attack Speed`, `Casting Speed`, or `Armor` for allies. | Unique per source |

> **`Attack Speed (AS)` vs `Casting Speed (CS)` Scaling:**
> - `Attack Speed` scales basic attack cadence and physical skill frequency.
> - `Casting Speed` reduces spell cast/cooldown durations for **Morgana**, heals for **Lyra**, and tactical/support abilities (`Effective CD = Base CD / (1 + CS_bonus)`).

---

## 3. Hero 1 — VALERIA · Tank (Female) — *Bastion Guardian*

### Base Kit
| Slot | Name | Type / CD | Effect |
| :--- | :--- | :--- | :--- |
| **Basic** | *Shield Strike* | Melee · Auto | Deals `100% AD + WD` damage. Generates `2.5×` Threat. |
| **Skill 1** | *Iron Taunt* | Frontal Cone · `6s` | Deals `140% AD` in a frontal cone and applies **Taunt** (`4s`). |
| **Skill 2** | *Sacred Aegis* | Self · `12s` | Grants a **Shield** equal to `18% Max HP` for `5s`. |
| **Ultimate** | *Immortal Bastion* | `100 Energy` | Reduces damage taken by `45%` for `6s` and unleashes a wide `220% AD` pulse with massive Threat. |

### Branch A — BULWARK *(Pure Mitigation & Wave Control)*
| Tier | ID | Name | Ranks | Description |
| :-: | :--- | :--- | :-: | :--- |
| **T1** | `val_a_1a` | **Steel Skin** | `0/3` | Increases Armor by `+8% / +16% / +24%`. |
| **T1** | `val_a_1b` | **Iron Will** | `0/3` | Increases Stamina by `+7% / +14% / +21%`. |
| **T2** | `val_a_2` | **Shield Wall** | `0/1` | *Upgrades Sacred Aegis:* While the shield holds, take `15%` less damage and increase Threat radius by `+40%`. |
| **T3** | `val_a_3a` | **Heavy Counter** | `0/2` | When hit, reflect `15% / 30%` of your Armor as melee AoE damage (`1.5s` internal CD, generates Threat). |
| **T3** | `val_a_3b` | **Unyielding Presence** | `0/2` | Enemies hit by *Iron Taunt* have their Attack Speed reduced by `12% / 24%` for `4s`. |
| **T4** | `val_a_4` | **Unbreakable Fortress** *(Capstone)* | `0/1` | *Immortal Bastion* grants `-30%` damage taken to the **entire party** for `6s`, applies **arena-wide Taunt**, and heals Valeria for `15% Max HP`. |

### Branch B — COMMANDER *(Off-Tank / Party Aura Support)*
| Tier | ID | Name | Ranks | Description |
| :-: | :--- | :--- | :-: | :--- |
| **T1** | `val_b_1a` | **Martial Fervor** | `0/3` | Increases Attack Speed by `+8% / +16% / +24%`. |
| **T1** | `val_b_1b` | **Vanguard Discipline** | `0/3` | Increases Attack Damage by `+6% / +12% / +18%` and Stamina by `+4% / +8% / +12%`. |
| **T2** | `val_b_2` | **War Cry** | `0/1` | *Transforms Sacred Aegis:* Self-shield reduced to `12% Max HP`, but grants the **entire party** `+15% Attack Damage` for `6s`. |
| **T3** | `val_b_3a` | **Break Ranks** | `0/2` | *Iron Taunt* applies **Armor Shred** (`-15% / -30% Armor`) for `5s`. |
| **T3** | `val_b_3b` | **Inspiring Leadership** | `0/2` | Passive Party Aura: Allies gain `+5% / +10% Attack Speed` and `+5% / +10% Casting Speed`. |
| **T4** | `val_b_4` | **Assault Banner** *(Capstone)* | `0/1` | *Immortal Bastion* plants a War Banner for `8s`: allies gain `+25% Attack Damage` and `+15% Attack/Casting Speed`, and Valeria's hits heal the lowest-HP ally for `5%` of damage dealt. |

---

## 4. Hero 2 — LYRA · Healer (Female) — *Light Oracle*

### Base Kit
| Slot | Name | Type / CD | Effect |
| :--- | :--- | :--- | :--- |
| **Basic** | *Light Bolt* | Ranged · Auto | Deals `80% AD + WD` damage to target enemy. |
| **Skill 1** | *Radiant Heal* | Ally · `4.5s` (`CS`) | Heals the lowest `% HP` ally for `160% AD`. |
| **Skill 2** | *Renewing Prayer* | Ally · `11s` (`CS`) | Applies a **HoT** to the most injured ally (`180% AD` over `6s`). |
| **Ultimate** | *Divine Sanctuary* | `100 Energy` | Instantly heals the **entire party** for `240% AD` and cleanses Slows. |

### Branch A — RESTORATION *(Pure Healing & Survival)*
| Tier | ID | Name | Ranks | Description |
| :-: | :--- | :--- | :-: | :--- |
| **T1** | `lyr_a_1a` | **Swift Grace** | `0/3` | Increases Casting Speed by `+8% / +16% / +24%`. |
| **T1** | `lyr_a_1b` | **Devout Heart** | `0/3` | Increases direct Healing and HoT power by `+8% / +16% / +24%`. |
| **T2** | `lyr_a_2` | **Protective Halo** | `0/1` | *Upgrades Renewing Prayer:* Affects the **2 lowest `% HP` allies** and grants them an initial **Shield** equal to `10% Max HP` (`4s`). |
| **T3** | `lyr_a_3a` | **Emergency Light** | `0/2` | *Radiant Heal* heals for `+20% / +40%` more if the target is below `45% HP`. |
| **T3** | `lyr_a_3b` | **Blessed Mantle** | `0/2` | *Radiant Heal* grants the target `+10% / +20% Armor` for `4s`. |
| **T4** | `lyr_a_4` | **Guardian Angel** *(Capstone)* | `0/1` | *Divine Sanctuary* leaves a sacred ground for `6s` healing the party for `40% AD/s`; once per run, prevents a fatal blow on an ally, leaving them at `25% HP` with a `2s` Shield. |

### Branch B — DISCIPLINE *(Hybrid Healer / Offensive Support)*
| Tier | ID | Name | Ranks | Description |
| :-: | :--- | :--- | :-: | :--- |
| **T1** | `lyr_b_1a` | **Sacred Smite** | `0/3` | Increases Attack Damage by `+8% / +16% / +24%`. |
| **T1** | `lyr_b_1b` | **Channeled Fervor** | `0/3` | Increases Casting Speed by `+6% / +12% / +18%` and Ultimate Energy generation by `+5% / +10% / +15%`. |
| **T2** | `lyr_b_2` | **Atonement** | `0/1` | *Transforms Renewing Prayer:* Blesses the party for `8s`; `65%` of all damage Lyra deals automatically heals the lowest `% HP` ally. |
| **T3** | `lyr_b_3a` | **Luminous Judgment** | `0/2` | *Light Bolt* applies **Vulnerability** (`+8% / +16%` damage taken from the whole party) for `4s`. |
| **T3** | `lyr_b_3b` | **Battle Hymn** | `0/2` | *Radiant Heal* grants the healed ally `+10% / +20% Attack Speed` and `Casting Speed` for `4s`. |
| **T4** | `lyr_b_4` | **Solar Ascension** *(Capstone)* | `0/1` | *Divine Sanctuary* also unleashes a solar nova dealing `250% AD` AoE damage (triggering *Atonement*) and grants the entire party `+20% Attack Damage` for `8s`. |

---

## 5. Hero 3 — KAEL · DPS Melee (Male) — *Shadowblade*

### Base Kit
| Slot | Name | Type / CD | Effect |
| :--- | :--- | :--- | :--- |
| **Basic** | *Quick Slash* | Melee · Auto | Deals `105% AD + WD` damage at fast attack cadence. |
| **Skill 1** | *Lethal Thrust* | Melee · `5s` (`AS`) | Deals `180% AD` to the priority target in range. |
| **Skill 2** | *Blade Dance* | Frontal Arc · `10s` | Unleashes 3 rapid frontal slashes (`3 × 85% AD`). |
| **Ultimate** | *Steel Tempest* | `100 Energy` | Dashes to the priority target (Boss/Elite), unleashing `420% AD` over `2.5s` (immune to Slow). |

### Branch A — EXECUTIONER *(Single-Target Boss/Elite Melter + Bleed)*
| Tier | ID | Name | Ranks | Description |
| :-: | :--- | :--- | :-: | :--- |
| **T1** | `kae_a_1a` | **Mortal Edge** | `0/3` | Increases Attack Damage by `+8% / +16% / +24%`. |
| **T1** | `kae_a_1b` | **Duelist Reflexes** | `0/3` | Increases Attack Speed by `+8% / +16% / +24%`. |
| **T2** | `kae_a_2` | **Open Wound** | `0/1` | *Transforms Blade Dance:* Focuses all 3 strikes on a single target and applies **Bleed** (`180% AD` over `5s`, stacks up to `2`). |
| **T3** | `kae_a_3a` | **Executioner's Instinct** | `0/2` | Grants `15% / 30%` Critical Strike chance (`175%` damage) against Elites, Bosses, or enemies below `50% HP`. |
| **T3** | `kae_a_3b` | **Bloodthirst** | `0/2` | Grants `6% / 12%` **Leech** on damage dealt by *Lethal Thrust* and *Bleed*. |
| **T4** | `kae_a_4` | **Final Verdict** *(Capstone)* | `0/1` | *Steel Tempest* deals `+50%` bonus damage to Elites and Bosses and instantly detonates active *Bleed* stacks for `150%` of their remaining damage. |

### Branch B — WHIRLWIND *(Sustained AoE Cleave + Off-Tank Bruiser)*
| Tier | ID | Name | Ranks | Description |
| :-: | :--- | :--- | :-: | :--- |
| **T1** | `kae_b_1a` | **Battle Vigor** | `0/3` | Increases Stamina by `+8% / +16% / +24%` and Armor by `+5% / +10% / +15%`. |
| **T1** | `kae_b_1b` | **Spinning Momentum** | `0/3` | Increases Attack Speed by `+7% / +14% / +21%` and Attack Damage by `+4% / +8% / +12%`. |
| **T2** | `kae_b_2` | **Cutting Cyclone** | `0/1` | *Transforms Blade Dance:* Strikes in a full `360°` circle with `+30%` radius and reduces cooldown by `2s` (`10s → 8s`). |
| **T3** | `kae_b_3a` | **Sunder Armor** | `0/2` | Enemies hit by *Cutting Cyclone* suffer **Armor Shred** (`-10% / -20% Armor`) for `5s`. |
| **T3** | `kae_b_3b` | **Wave Adrenaline** | `0/2` | Per enemy in melee range (max 5): gain `+4% / +8% Attack Speed` and `+3% / +6%` **Leech**. |
| **T4** | `kae_b_4` | **Endless Storm** *(Capstone)* | `0/1` | *Steel Tempest* becomes a `4s` continuous `360°` whirlwind (`480% AD` total AoE) that lightly pulls nearby normal mobs and grants a `25% Max HP` Shield. |

---

## 6. Hero 4 — SYLVA · DPS Ranged (Female) — *Huntress*

### Base Kit
| Slot | Name | Type / CD | Effect |
| :--- | :--- | :--- | :--- |
| **Basic** | *Precise Shot* | Ranged · Auto | Deals `100% AD + WD` damage at long range. |
| **Skill 1** | *Double Shot* | Ranged · `5.5s` (`AS`) | Fires 2 rapid arrows (`2 × 110% AD`) at the current target. |
| **Skill 2** | *Rain of Arrows* | AoE · `11s` | Fires a volley over the target cluster (`170% AD` medium radius). |
| **Ultimate** | *Huntress Barrage* | `100 Energy` | Fires a rapid salvo of 8 piercing arrows (`8 × 65% AD`) at priority targets. |

### Branch A — MARKSMAN *(Hyper-Speed Pure DPS & Piercing Crits)*
| Tier | ID | Name | Ranks | Description |
| :-: | :--- | :--- | :-: | :--- |
| **T1** | `syl_a_1a` | **Lethal Cadence** | `0/3` | Increases Attack Speed by `+9% / +18% / +27%`. |
| **T1** | `syl_a_1b` | **Longbow Mastery** | `0/3` | Increases Attack Damage by `+8% / +16% / +24%`. |
| **T2** | `syl_a_2` | **Piercing Arrow** | `0/1` | *Transforms Rain of Arrows:* Fires a long-range linear shot piercing all enemies in a line for `260% AD`, ignoring `35% Armor`. |
| **T3** | `syl_a_3a` | **Hawkeye** | `0/2` | Every `4th` basic attack is a guaranteed **Critical Strike** (`160% / 190%` damage). |
| **T3** | `syl_a_3b` | **Steady Focus** | `0/2` | Consecutive hits on the same target grant `+4% / +8%` damage per stack (max 5 stacks). |
| **T4** | `syl_a_4` | **Phoenix Shot** *(Capstone)* | `0/1` | After casting *Huntress Barrage*, gain `+45% Attack Speed` for `6s` and every basic attack fires a **split arrow** at another nearby enemy for `60%` damage. |

### Branch B — TRAPPER *(Flex DPS / Support: Marks & Wave Control)*
| Tier | ID | Name | Ranks | Description |
| :-: | :--- | :--- | :-: | :--- |
| **T1** | `syl_b_1a` | **Tactical Munitions** | `0/3` | Increases Attack Damage by `+7% / +14% / +21%` and Casting Speed by `+5% / +10% / +15%`. |
| **T1** | `syl_b_1b` | **Light Step** | `0/3` | Increases Attack Speed by `+6% / +12% / +18%` and Movement/Kiting Speed by `+10% / +20% / +30%`. |
| **T2** | `syl_b_2` | **Frostbite Trap** | `0/1` | *Upgrades Rain of Arrows:* Leaves a `5s` trap zone that applies **Slow (`-35%`)** and deals `120% AD` bonus damage over time. |
| **T3** | `syl_b_3a` | **Hunter's Mark** | `0/2` | *Double Shot* applies **Vulnerability** (`+10% / +20%` damage taken from the whole party) for `5s`. |
| **T3** | `syl_b_3b` | **Hunting Net** | `0/2` | Slowed enemies take `+10% / +20%` more damage from Sylva and attack `15% / 30%` slower. |
| **T4** | `syl_b_4` | **Coordinated Ambush** *(Capstone)* | `0/1` | *Huntress Barrage* marks all hit targets with **Prime Prey** (`+25%` damage taken from the whole party and **Slow `-40%`** for `7s`) and reduces active skill cooldowns of allies by `2s`. |

---

## 7. Hero 5 — MORGANA · DPS Mage (Female) — *Arcanist*

### Base Kit
| Slot | Name | Type / CD | Effect |
| :--- | :--- | :--- | :--- |
| **Basic** | *Arcane Bolt* | Ranged · Auto | Deals `95% AD + WD` magical projectile damage. |
| **Skill 1** | *Fire Orb* | Small AoE · `5s` (`CS`) | Deals `155% AD` to target and adjacent enemies. |
| **Skill 2** | *Elemental Nova* | AoE · `11s` (`CS`) | Deals `210% AD` centered on the densest enemy cluster. |
| **Ultimate** | *Arcane Meteor* | `100 Energy` | After `0.6s`, drops a wide-radius meteor dealing `380% AD` AoE damage. |

### Branch A — PYROMANCY *(Massive AoE Burst & Chain Explosions)*
| Tier | ID | Name | Ranks | Description |
| :-: | :--- | :--- | :-: | :--- |
| **T1** | `mor_a_1a` | **Living Flame** | `0/3` | Increases Attack Damage by `+9% / +18% / +27%`. |
| **T1** | `mor_a_1b` | **Quick Cast** | `0/3` | Increases Casting Speed by `+8% / +16% / +24%`. |
| **T2** | `mor_a_2` | **Ignition** | `0/1` | *Upgrades Fire Orb & Elemental Nova:* Both apply **Burn** (`100% AD` over `4s`) to all enemies hit. |
| **T3** | `mor_a_3a` | **Shockwave** | `0/2` | Increases all AoE skill radii by `+15% / +30%` and skill damage by `+8% / +16%`. |
| **T3** | `mor_a_3b` | **Relentless Embers** | `0/2` | Per burning enemy on the battlefield (max 6): gain `+4% / +8% Casting Speed`. |
| **T4** | `mor_a_4` | **Cataclysm** *(Capstone)* | `0/1` | Burning enemies **explode on death** for `140% AD` AoE damage and spread **Burn**; *Arcane Meteor* leaves burning ground for `5s` (`200% AD` extra). |

### Branch B — CHRONOMANCY *(Flex Support / Time Control & Party Haste)*
| Tier | ID | Name | Ranks | Description |
| :-: | :--- | :--- | :-: | :--- |
| **T1** | `mor_b_1a` | **Time Flow** | `0/3` | Increases Casting Speed by `+9% / +18% / +27%`. |
| **T1** | `mor_b_1b` | **Mana Barrier** | `0/3` | Increases Stamina by `+8% / +16% / +24%` and Attack Damage by `+6% / +12% / +18%`. |
| **T2** | `mor_b_2` | **Stasis Field** | `0/1` | *Transforms Elemental Nova:* Unleashes a chronomantic pulse (`150% AD`) applying **Slow `-45%`** and reducing affected enemies' damage dealt by `20%` for `4s`. |
| **T3** | `mor_b_3a` | **Echo of Time** | `0/2` | Casting *Fire Orb* or *Stasis Field* reduces active skill cooldowns of the entire party by `0.5s / 1.0s`. |
| **T3** | `mor_b_3b` | **Aether Bubble** | `0/2` | Every `10s`, grants a **Shield** (`10% / 18%` of Morgana's Max HP) to the lowest-HP ally and boosts their Attack & Casting Speed by `+10% / +20%` for `4s`. |
| **T4** | `mor_b_4` | **Time Distortion** *(Capstone)* | `0/1` | *Arcane Meteor* also creates a `8s` Chrono Dome: the entire party gains **`+30% Attack Speed` and `+30% Casting Speed`**, while all enemies suffer **Slow `-40%`** (`-25%` on Bosses). |

---

## 8. Recommended Party & Gear Set Synergies

| Archetype | 4-Hero Squad | Active Branches | Key Gear Sets | Specialty |
| :--- | :--- | :--- | :--- | :--- |
| **Boss Wall (Floor ×10)** | Valeria + Lyra + Kael + Morgana | *Bulwark* + *Restoration* + *Executioner* + *Pyromancy* | *Bastion's Aegis* + *Sacred Dawn* + *Crimson Fang* + *Arcane Ash* | Maximum safety vs. Floor ×10 Bosses: Morgana wipes waves, Kael melts the Boss. |
| **Chrono Control** | Valeria + Lyra + Sylva + Morgana | *Bulwark* + *Restoration* + *Trapper* + *Chronomancy* | *Bastion's Aegis* + *Sacred Dawn* + *Sovereign's Banner* | Heavy wave Slows + fast party cooldowns; excels when pushing under recommended Gear Score. |
| **Speed Clear Blitz** | Valeria + Lyra + Kael + Sylva | *Commander* + *Discipline* + *Whirlwind* + *Marksman* | *Sovereign's Banner* + *Crimson Fang* | Stacked `AD`/`AS`/`CS` auras, Armor Shred, and Vulnerability for ultra-fast clears. |
| **Double Ranged Backline** | Valeria + Lyra + Sylva + Morgana | *Commander* + *Discipline* + *Marksman* + *Pyromancy* | *Bastion's Aegis* + *Crimson Fang* + *Arcane Ash* | High safe backline DPS while Valeria anchors the frontline. |

---

## 9. TypeScript Data Model (`src/data/talents.ts`)

```ts
export type TalentTier = 1 | 2 | 3 | 4;

export interface TalentNodeDef {
  id: string;                 // e.g. 'mor_a_4'
  heroId: HeroId;
  branch: 'A' | 'B';
  tier: TalentTier;
  slot: 'left' | 'right' | 'center';
  pointsRequiredInBranch: 0 | 3 | 4 | 8;
  maxRank: 1 | 2 | 3;
  name: string;               // English UI title
  descriptionByRank: string[]; // English UI copy per rank
  statModifiers?: Partial<Record<'adPct' | 'staPct' | 'asPct' | 'csPct' | 'armPct' | 'healPct' | 'ultGenPct', number[]>>;
  combatEffectId?: string;
}
```
