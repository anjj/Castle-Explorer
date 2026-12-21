/**
 * Castle Explorer — Canonical Shared TypeScript Contracts
 *
 * Pure domain types shared across src/data/*, src/engine/*, src/canvas/*,
 * src/store/*, and src/ui/*. Keep all in-game terminology strictly English.
 */

// ============================================================================
// 1. Heroes, Skills & Talent Trees
// ============================================================================

export type HeroId = 'valeria' | 'lyra' | 'kael' | 'sylva' | 'morgana';

export type HeroSkinId = 'classic' | 'winter' | 'scifi';

export interface HeroSkinDef {
  id: HeroSkinId;
  heroId: HeroId;
  name: string;
  theme: 'Classic' | 'Winterfest' | 'Galactic Sci-Fi';
  tagline: string;
  spritePath: string;
  portraitPath: string;
  accentColor: string;
}

export type HeroRole =
  | 'tank'
  | 'healer'
  | 'dps_melee'
  | 'dps_ranged'
  | 'dps_mage';

export type Gender = 'F' | 'M';

export type BranchId = 'A' | 'B';

export type AttackRangeType = 'melee' | 'ranged';

export type HeroSkillSlot = 'basic' | 'skill1' | 'skill2' | 'ultimate';

export type SkillCooldownScaling = 'none' | 'attackSpeed' | 'castingSpeed';

export interface HeroSkillDef {
  slot: HeroSkillSlot;
  name: string;
  description: string;
  cooldownSec: number;
  scaling: SkillCooldownScaling;
  energyCost?: number;
  energyGain?: number;
  rangePx?: number;
  aoeRadiusPx?: number;
}

export interface HeroBaseStats {
  attackDamage: number;
  spellDamage: number;
  plusHealing: number;
  stamina: number;
  attackSpeed: number; // Base attacks per second
  castingSpeed: number; // Base casting speed multiplier (e.g. 1.0)
  armor: number;
  moveSpeed: number; // Arena movement speed (px/sec)
  attackRange: number; // Preferred attack range (px)
  threatMultiplier: number; // Passive aggro multiplier (e.g. 2.5 for Tank)
}

export interface HeroBranchMeta {
  id: BranchId;
  name: string;
  subtitle: string;
  roleTag: string;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  title: string;
  role: HeroRole;
  roleLabel: string;
  gender: Gender;
  rangeType: AttackRangeType;
  accentColor: string;
  baseStats: HeroBaseStats;
  branches: Record<BranchId, HeroBranchMeta>;
  skills: Record<HeroSkillSlot, HeroSkillDef>;
}

export type TalentTier = 1 | 2 | 3 | 4;

export type TalentSlot = 'left' | 'right' | 'center';

/**
 * Percentage-based talent stat modifier keys.
 * All values in TalentNodeDef.statModifiers are decimal fractions (e.g. 0.08 = +8%).
 */
export type TalentStatModKey =
  | 'adPct'
  | 'sdPct'
  | 'phPct'
  | 'staPct'
  | 'asPct'
  | 'csPct'
  | 'armPct'
  | 'healPct'
  | 'ultGenPct'
  | 'moveSpeedPct';

export interface TalentNodeDef {
  id: string; // e.g. 'mor_a_4'
  heroId: HeroId;
  branch: BranchId;
  tier: TalentTier;
  slot: TalentSlot;
  pointsRequiredInBranch: 0 | 3 | 4 | 8;
  maxRank: 1 | 2 | 3;
  name: string;
  descriptionByRank: string[];
  statModifiers?: Partial<Record<TalentStatModKey, number[]>>;
  combatEffectId?: string;
}

// ============================================================================
// 2. Gear, Stats, Rarities & Gear Sets
// ============================================================================

export type GearSlot = 'weapon' | 'armor' | 'trinket';

export type Rarity = 'blue' | 'epic' | 'legendary' | 'mystic';

export type StatKey =
  | 'attackDamage'
  | 'spellDamage'
  | 'plusHealing'
  | 'stamina'
  | 'attackSpeed'
  | 'castingSpeed'
  | 'armor';

/**
 * Single stat modifier roll on gear or set bonuses.
 * - mode === 'flat': absolute numeric value (or speed rating for AS/CS)
 * - mode === 'pct': decimal fraction (e.g. 0.15 means +15%)
 */
export interface StatModifier {
  stat: StatKey;
  mode: 'flat' | 'pct';
  value: number;
}

export interface GearImplicit {
  stat: 'weaponDamage' | 'baseArmor';
  value: number;
}

export type SetId =
  | 'bastions_aegis'
  | 'sacred_dawn'
  | 'crimson_fang'
  | 'arcane_ash'
  | 'sovereigns_banner';

export interface SetDef {
  id: SetId;
  name: string;
  materialName: string;
  bossFloor: number; // 10, 20, 30, 40, 50
  idealRole: string;
  bonus2Description: string;
  bonus3Description: string;
  bonus2Modifiers: StatModifier[];
  bonus3EffectId: string;
}

export type SetMaterialsMap = Record<SetId, number>;

export type ItemArchetype = 'tank' | 'healer' | 'melee' | 'ranged' | 'caster';

export interface GearItem {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  iLvl: number;
  archetype?: ItemArchetype;
  implicit?: GearImplicit;
  affixes: StatModifier[];
  setId?: SetId;
  gearScore: number;
  evolution?: number;
  locked?: boolean;
}

export type RarityWeights = Record<Rarity, number>;

// ============================================================================
// 3. Materials & Forge
// ============================================================================

export type MaterialKey =
  | 'ironShards'
  | 'arcaneDust'
  | 'starCores'
  | 'bossEssence';

export type MaterialsMap = Record<MaterialKey, number>;

export type PartialMaterials = Partial<MaterialsMap>;

export type ForgeTier = 'standard' | 'refined' | 'master';

// ============================================================================
// 4. Castle Buildings, Auto-Salvage, Potions & Party Presets
// ============================================================================

export type CastleBuildingId = 'blacksmith' | 'barracks' | 'vault' | 'alchemy';

export interface CastleMilestoneDef {
  level: number;
  label: string;
  description: string;
}

export interface CastleBuildingDef {
  id: CastleBuildingId;
  name: string;
  subtitle: string;
  effectSummary: string;
  milestones: CastleMilestoneDef[];
}

export interface AutoSalvageConfig {
  enabled: boolean;
  rarities: Rarity[]; // e.g. ['blue']
  keepUpgrades: boolean;
}

export interface CastleState {
  blacksmithLevel: number;
  barracksLevel: number;
  vaultLevel: number;
  alchemyLevel: number;
  autoSalvage: AutoSalvageConfig;
}

export type PotionId = 'healing' | 'bastion' | 'fury';

export interface PotionDef {
  id: PotionId;
  name: string;
  description: string;
  baseCooldownSec: number;
  unlockAlchemyLevel: number;
}

export interface FormationPos {
  row: 0 | 1 | 2;
  col: 0 | 1 | 2;
}

export interface PartyPreset {
  id: string;
  name: string;
  activeHeroIds: HeroId[];
  branches: Record<HeroId, BranchId>;
  formation: Record<HeroId, FormationPos>;
  potions: [PotionId, PotionId | null];
}

// ============================================================================
// 5. Computed Hero Stats
// ============================================================================

export interface ComputedHeroStats {
  heroId: HeroId;
  hp: number;
  maxHp: number;
  weaponDamage: number;
  attackDamage: number;
  spellDamage: number;
  plusHealing: number;
  stamina: number;
  attackSpeed: number; // Effective attacks per second
  castingSpeed: number; // Effective casting speed multiplier (1.0 = baseline)
  armor: number;
  armorMitigation: number; // 0..1 damage reduction fraction at reference floor
  moveSpeed: number;
  attackRange: number;
  threatMultiplier: number;
  healingPowerPct: number; // Decimal bonus (e.g. 0.24 = +24% healing)
  ultGenPct: number; // Decimal bonus (e.g. 0.15 = +15% energy gain)
  gearScore: number;
  activeSets: Record<SetId, number>; // Equipped piece count (0..3) per SetId
  talentRanks: Record<string, number>;
  activeBranch: BranchId;
}

// ============================================================================
// 6. Dungeons, Idle Metrics, Loot Buffer & Offline Summary
// ============================================================================

export type FloorType = 'standard' | 'vanguard' | 'boss';

export interface IdleMetrics {
  floor: number;
  evolution?: number;
  gearReq: number;
  powerRatio: number; // PartyGS / GearReq(floor)
  speedFactor: number; // Clamped speed multiplier
  clearTimeSec: number;
  clearsPerHour: number;
  matsPerHour: number;
  itemsPerHour: number;
  isSweetSpot: boolean;
}

export interface IdleLootBuffer {
  clears: number;
  materials: MaterialsMap;
  setMaterials: SetMaterialsMap;
  items: GearItem[];
  autoSalvagedCount: number;
  autoSalvagedMaterials: MaterialsMap;
  unlockedRecipes: SetId[];
}

export interface OfflineSummary {
  elapsedSec: number;
  effectiveSec: number;
  offlineCapSec: number;
  floor: number;
  evolution?: number;
  clears: number;
  materials: MaterialsMap;
  setMaterials: SetMaterialsMap;
  itemsKept: GearItem[];
  autoSalvagedCount: number;
  autoSalvagedMaterials: MaterialsMap;
  unlockedRecipes: SetId[];
  bagOverflowSalvagedCount: number;
}

// ============================================================================
// 7. Persistence Schema (SaveDataV1)
// ============================================================================

export interface HeroEquipmentSlots {
  weaponId: string | null;
  armorId: string | null;
  trinketId: string | null;
}

export interface HeroSaveState {
  activeBranch: BranchId;
  allocatedTalents: Record<string, number>; // nodeId -> points
  equipment: HeroEquipmentSlots;
  activeSkin?: HeroSkinId;
}

export interface SaveDataV1 {
  version: 1;
  statSquishVersion?: number;
  savedAt: number; // Unix timestamp ms (used for Offline calculation)
  progression: {
    highestClearedFloor: number; // 0 initially; N after clearing Floor N
    activeIdleFloor: number; // 0 until Floor 1 cleared, then 1..highestClearedFloor
    idleAccumulatorSec: number; // Partial progress of current Idle clear
    evolution: number; // 0 = Base Castle, 1 = +1, 2 = +2, ...
    highestEvolution: number;
    unlockedSetRecipes: SetId[];
    recipePity: Record<string, number>; // 0..100 progress per Floor x10 Boss
  };
  materials: MaterialsMap;
  setMaterials: SetMaterialsMap;
  heroes: Record<HeroId, HeroSaveState>;
  party: {
    activeHeroIds: HeroId[]; // Exactly 4 heroes
    formation: Record<HeroId, FormationPos>;
    potions: [PotionId, PotionId | null];
    autoUltimate: boolean;
    autoPotion: boolean;
    autoPotionThreshold: number; // e.g. 0.40
    autoPlay: boolean; // Auto-advance to next floor 10s after victory (stops on defeat)
    presets: PartyPreset[];
  };
  inventory: GearItem[];
  castle: CastleState;
  pendingIdleLoot: IdleLootBuffer;
}

// ============================================================================
// 8. Active Combat Contracts (combat-engine <-> arena-canvas <-> ui)
// ============================================================================

export interface ArenaBounds {
  width: number;
  height: number;
}

export interface Vec2 {
  x: number;
  y: number;
}

export type StatusEffectType =
  | 'taunt'
  | 'shield'
  | 'hot'
  | 'armor_shred'
  | 'vulnerability'
  | 'slow'
  | 'bleed'
  | 'burn'
  | 'stun'
  | 'ad_buff'
  | 'haste_buff'
  | 'armor_buff'
  | 'dr_buff'
  | 'atonement'
  | 'dmg_down';

export interface StatusEffect {
  id: string;
  type: StatusEffectType;
  sourceId: string;
  sourceTag?: string; // Unique key for non-stacking buffs/auras
  remainingSec: number;
  durationSec: number;
  value: number; // Shield HP, tick amount, or decimal fraction (e.g. 0.25)
  stacks?: number; // e.g. Bleed up to 2 stacks
  tickTimerSec?: number; // 1s tick accumulator for HoT/Bleed/Burn
  tauntTargetId?: HeroId;
}

export interface CombatHero {
  id: HeroId;
  name: string;
  role: HeroRole;
  accentColor: string;
  skinId: HeroSkinId;
  alive: boolean;
  pos: Vec2;
  facingRad: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number; // Total active shield HP (capped at 50% maxHp)
  energy: number; // 0..100
  maxEnergy: number; // 100
  stats: ComputedHeroStats;
  activeBranch: BranchId;
  basicAttackTimerSec: number;
  skill1CooldownSec: number;
  skill1MaxCooldownSec: number;
  skill2CooldownSec: number;
  skill2MaxCooldownSec: number;
  targetId: string | null;
  statuses: StatusEffect[];
  // Animation cues for ArenaRenderer (time since event, or high number when idle)
  lastAttackAnimSec: number;
  lastHitAnimSec: number;
  lastUltAnimSec: number;
  // Runtime counters for talent / set triggers
  basicAttackCount: number;
  steadyFocusTargetId: string | null;
  steadyFocusStacks: number;
  phoenixBuffSec: number;
  whirlwindChannelSec: number;
  counterInternalCdSec: number;
  aetherBubbleTimerSec: number;
  bastionSetTimerSec: number;
  guardianAngelUsed: boolean;
}

export type EnemyKind =
  | 'normal_melee'
  | 'normal_ranged'
  | 'elite'
  | 'boss'
  | 'great_boss';

export type BossArchetype =
  | 'orc_warlord'
  | 'shadow_rogue'
  | 'summoner'
  | 'pyro_mage'
  | 'cauldron';

export interface EnemyArchetypeDef {
  kind: EnemyKind;
  baseName: string;
  hpMult: number;
  atkMult: number;
  armorBase: number;
  attackSpeed: number;
  moveSpeed: number;
  attackRange: number;
  radius: number;
  color: string;
}

export interface WaveEntry {
  kind: EnemyKind;
  count: number;
}

export interface WaveDef {
  waveNumber: number; // 1..8
  timeSec: number; // 0..170
  entries: WaveEntry[];
}

export interface CombatEnemy {
  id: string;
  kind: EnemyKind;
  name: string;
  alive: boolean;
  pos: Vec2;
  facingRad: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  attackDamage: number;
  armor: number;
  attackSpeed: number;
  moveSpeed: number;
  attackRange: number;
  attackTimerSec: number;
  specialCooldownSec: number;
  special2CooldownSec: number;
  targetHeroId: HeroId | null;
  threatTable: Record<HeroId, number>;
  statuses: StatusEffect[];
  lastAttackAnimSec: number;
  lastHitAnimSec: number;
  isCastingTelegraph: boolean;
  // Biome Boss (x10) mechanics
  bossArchetype?: BossArchetype;
  isSummoned?: boolean;
  invisibleSec?: number;
  invulnerableSec?: number;
  enrageTimerSec?: number;
  cauldronPhase?: 'summoning' | 'exposed';
  cauldronStage?: number;
  summonThresholdsTriggered?: number;
  ability1TimerSec?: number;
  ability2TimerSec?: number;
  ability3TimerSec?: number;
}

export type TelegraphShape = 'circle' | 'cone' | 'line';

export interface Telegraph {
  id: string;
  sourceEnemyId: string;
  label?: string;
  shape: TelegraphShape;
  origin: Vec2;
  radius: number;
  angleRad?: number; // Required when shape === 'cone'
  coneHalfAngleRad?: number; // Required when shape === 'cone'
  endPos?: Vec2; // Required when shape === 'line'
  widthPx?: number; // Required when shape === 'line'
  maxHpPctDamage?: number; // Optional % of hero maxHp dealt directly
  elapsedSec: number;
  durationSec: number;
  damage: number;
  resolved: boolean;
}

export type ProjectileKind =
  | 'bolt'
  | 'arrow'
  | 'piercing_arrow'
  | 'fire_orb'
  | 'light_bolt'
  | 'enemy_bolt';

export interface Projectile {
  id: string;
  faction: 'hero' | 'enemy';
  sourceId: string;
  pos: Vec2;
  targetPos: Vec2;
  targetId?: string;
  speedPxPerSec: number;
  radius: number;
  color: string;
  piercing?: boolean;
  hitEntityIds?: string[];
  aoeRadius?: number;
  damage: number;
  isCrit?: boolean;
  kind: ProjectileKind;
  onHitEffect?: 'burn' | 'vulnerability' | 'slow' | 'split';
  onHitValue?: number;
  onHitDurationSec?: number;
  elapsedSec: number;
  maxLifetimeSec: number;
}

export type GroundZoneKind =
  | 'sacred_ground'
  | 'war_banner'
  | 'frostbite_trap'
  | 'burning_ground'
  | 'chrono_dome'
  | 'meteor_strike';

export interface GroundZone {
  id: string;
  kind: GroundZoneKind;
  sourceHeroId: HeroId;
  pos: Vec2;
  radius: number;
  elapsedSec: number;
  durationSec: number;
  tickTimerSec: number;
  value: number;
  color: string;
}

export type FloatingTextKind =
  | 'damage'
  | 'crit'
  | 'heal'
  | 'shield'
  | 'enemy_damage'
  | 'status';

export interface FloatingText {
  id: string;
  text: string;
  kind: FloatingTextKind;
  pos: Vec2;
  elapsedSec: number;
  durationSec: number;
}

export interface CombatPotionSlot {
  potionId: PotionId;
  charges: number;
  maxCharges: number;
  cooldownSec: number;
  maxCooldownSec: number;
  potencyMult: number;
}

export interface CombatHeroStatsSummary {
  heroId: HeroId;
  damageDealt: number;
  healingDone: number;
  damageTaken: number;
  kills: number;
}

export type CombatStatus = 'running' | 'victory' | 'defeat';

export interface CombatState {
  floor: number;
  evolution: number;
  floorType: FloorType;
  wingName: string;
  arena: ArenaBounds;
  spawnPortals: Vec2[];
  elapsedSec: number;
  spawnDurationSec: number; // Always 180 (3:00)
  cleanupPhase: boolean;
  totalEnemies: number; // Always 50
  spawnedCount: number;
  killedCount: number;
  currentWave: number; // 0..8
  bossId: string | null;
  status: CombatStatus;
  speedMultiplier: 1 | 2;
  paused: boolean;
  autoUltimate: boolean;
  autoPotion: boolean;
  autoPotionThreshold: number;
  heroes: CombatHero[];
  enemies: CombatEnemy[];
  telegraphs: Telegraph[];
  projectiles: Projectile[];
  groundZones: GroundZone[];
  floatingTexts: FloatingText[];
  potions: [CombatPotionSlot, CombatPotionSlot | null];
  heroSummaries: Record<HeroId, CombatHeroStatsSummary>;
}

export type CombatCommand =
  | { type: 'cast_ultimate'; heroId: HeroId }
  | { type: 'use_potion'; slotIndex: 0 | 1 }
  | { type: 'toggle_pause' }
  | { type: 'set_speed'; speed: 1 | 2 }
  | { type: 'toggle_auto_ultimate' }
  | { type: 'toggle_auto_potion' };

export interface CombatInput {
  floor: number;
  evolution?: number;
  party: Array<{
    heroId: HeroId;
    stats: ComputedHeroStats;
    formation: FormationPos;
    skinId?: HeroSkinId;
  }>;
  potions: [PotionId, PotionId | null];
  alchemyLevel: number;
  autoUltimate: boolean;
  autoPotion: boolean;
  autoPotionThreshold: number;
  speedMultiplier?: 1 | 2;
  arena?: ArenaBounds;
  seed?: number;
}

export interface CombatRewards {
  isFirstClear: boolean;
  materials: MaterialsMap;
  setMaterials: SetMaterialsMap;
  items: GearItem[];
  autoSalvagedCount: number;
  autoSalvagedMaterials: MaterialsMap;
  recipeUnlocked: SetId | null;
  recipePityAfter?: number;
  talentPointEarned: boolean;
}

export interface CombatResult {
  floor: number;
  evolution: number;
  floorType: FloorType;
  wingName: string;
  outcome: 'victory' | 'defeat';
  durationSec: number;
  killedCount: number;
  totalEnemies: number;
  survivingHeroes: HeroId[];
  heroSummaries: Record<HeroId, CombatHeroStatsSummary>;
  rewards?: CombatRewards;
}

// ============================================================================
// 9. UI Navigation
// ============================================================================

export type AppTab = 'dungeon' | 'party' | 'gear' | 'forge' | 'castle';
