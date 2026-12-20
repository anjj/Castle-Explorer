import type { HeroId, HeroSkinDef, HeroSkinId } from '../types/game';

export const HERO_SKIN_IDS: readonly HeroSkinId[] = [
  'classic',
  'winter',
  'scifi',
];

export function isValidHeroSkinId(value: unknown): value is HeroSkinId {
  return (
    typeof value === 'string' &&
    (HERO_SKIN_IDS as readonly string[]).includes(value)
  );
}

export function getHeroSpritePath(
  heroId: HeroId,
  skinId: HeroSkinId = 'classic',
): string {
  return skinId === 'classic'
    ? `/assets/sprites/hero-${heroId}.png`
    : `/assets/sprites/hero-${heroId}-${skinId}.png`;
}

export function getHeroPortraitPath(
  heroId: HeroId,
  skinId: HeroSkinId = 'classic',
): string {
  return skinId === 'classic'
    ? `/assets/heroes/${heroId}.jpg`
    : `/assets/heroes/${heroId}-${skinId}.jpg`;
}

export interface SkinThemeMeta {
  id: HeroSkinId;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  cardBgClass: string;
  pedestalBgClass: string;
}

export const SKIN_THEMES: Record<HeroSkinId, SkinThemeMeta> = {
  classic: {
    id: 'classic',
    label: 'Classic',
    shortLabel: 'Classic',
    description: 'Original Castle Explorer regalia',
    badgeClass: 'bg-[#F4ECDC] text-ink-primary',
    cardBgClass: 'bg-[#FFFDF8]',
    pedestalBgClass: 'bg-[#F6EDD8]',
  },
  winter: {
    id: 'winter',
    label: 'Winterfest',
    shortLabel: 'Winter',
    description: 'Holiday plate, snow-fur & frost-star arms',
    badgeClass: 'bg-rose-100 text-rose-900',
    cardBgClass: 'bg-rose-50/45',
    pedestalBgClass: 'bg-[#EDF5FC]',
  },
  scifi: {
    id: 'scifi',
    label: 'Galactic Sci-Fi',
    shortLabel: 'Sci-Fi',
    description: 'Lightsabers, laser blasters & holo-tech',
    badgeClass: 'bg-sky-100 text-sky-900',
    cardBgClass: 'bg-sky-50/45',
    pedestalBgClass: 'bg-[#E8F1FB]',
  },
};

function makeHeroSkin(
  heroId: HeroId,
  id: HeroSkinId,
  name: string,
  theme: HeroSkinDef['theme'],
  tagline: string,
  accentColor: string,
): HeroSkinDef {
  return {
    id,
    heroId,
    name,
    theme,
    tagline,
    spritePath: getHeroSpritePath(heroId, id),
    portraitPath: getHeroPortraitPath(heroId, id),
    accentColor,
  };
}

export const HERO_SKINS_BY_HERO: Record<HeroId, readonly HeroSkinDef[]> = {
  valeria: [
    makeHeroSkin(
      'valeria',
      'classic',
      'Bastion Guardian',
      'Classic',
      'Oathsworn steel plate & lion-crest shield',
      '#2563EB',
    ),
    makeHeroSkin(
      'valeria',
      'winter',
      'Yuletide Bulwark',
      'Winterfest',
      'Snow-fur plate, holly wreath shield & starblade',
      '#DC2626',
    ),
    makeHeroSkin(
      'valeria',
      'scifi',
      'Star Vanguard',
      'Galactic Sci-Fi',
      'Cobalt trooper armor, hard-light shield & blue saber',
      '#0284C7',
    ),
  ],
  lyra: [
    makeHeroSkin(
      'lyra',
      'classic',
      'Light Oracle',
      'Classic',
      'Radiant sanctuary vestments & golden sunstaff',
      '#D97706',
    ),
    makeHeroSkin(
      'lyra',
      'winter',
      'Starlight Caroler',
      'Winterfest',
      'Festive fur-trimmed cloak, holly halo & star staff',
      '#15803D',
    ),
    makeHeroSkin(
      'lyra',
      'scifi',
      'Solar Holo-Medic',
      'Galactic Sci-Fi',
      'Pearl exo-robe, holo-halo & orbital plasma staff',
      '#0EA5E9',
    ),
  ],
  kael: [
    makeHeroSkin(
      'kael',
      'classic',
      'Shadowblade',
      'Classic',
      'Crimson scarf, night leather & twin steel daggers',
      '#B91C1C',
    ),
    makeHeroSkin(
      'kael',
      'winter',
      'Nutcracker Frostblade',
      'Winterfest',
      'Pine velvet tunic, striped scarf & twin frost blades',
      '#166534',
    ),
    makeHeroSkin(
      'kael',
      'scifi',
      'Void Sabre',
      'Galactic Sci-Fi',
      'Obsidian cyber-suit & twin blazing crimson sabers',
      '#E11D48',
    ),
  ],
  sylva: [
    makeHeroSkin(
      'sylva',
      'classic',
      'Huntress',
      'Classic',
      'Verdant ranger cloak & gilded recurve bow',
      '#15803D',
    ),
    makeHeroSkin(
      'sylva',
      'winter',
      'North Pole Ranger',
      'Winterfest',
      'Antler-crested red hood & holly star-arrow bow',
      '#B91C1C',
    ),
    makeHeroSkin(
      'sylva',
      'scifi',
      'Star Bounty Hunter',
      'Galactic Sci-Fi',
      'Emerald exo-armor, holo-visor & dual laser blasters',
      '#0F766E',
    ),
  ],
  morgana: [
    makeHeroSkin(
      'morgana',
      'classic',
      'Arcanist',
      'Classic',
      'Amethyst sorceress robes & arcane flame orb',
      '#7E22CE',
    ),
    makeHeroSkin(
      'morgana',
      'winter',
      'Frost-Star Sorceress',
      'Winterfest',
      'Crimson-midnight fur robes & crystalline frost star',
      '#1D4ED8',
    ),
    makeHeroSkin(
      'morgana',
      'scifi',
      'Galactic Force Mystic',
      'Galactic Sci-Fi',
      'Obsidian-violet force armor & crackling holocron',
      '#9333EA',
    ),
  ],
};

export function getHeroSkins(heroId: HeroId): readonly HeroSkinDef[] {
  return HERO_SKINS_BY_HERO[heroId];
}

export function getHeroSkinDef(
  heroId: HeroId,
  skinId?: HeroSkinId,
): HeroSkinDef {
  const skins = HERO_SKINS_BY_HERO[heroId];
  return skins.find((skin) => skin.id === skinId) ?? skins[0];
}
