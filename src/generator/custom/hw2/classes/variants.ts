/**
 * Hammerwatch 2's player classes as AE classes: each HW2 class becomes a class
 * mod (`hw2-wizard`) whose classes are its build variants (`hw2_wizard_frost`).
 * A variant has AE's shape: an attack, three actives and two passives, then the
 * AE twin class's misc and shared skills. Plan: docs/plans/hw2-classes.md.
 *
 * Plain data. HW2's own files are read and translated by `build.ts`.
 */

export type Hw2ClassId = 'paladin' | 'ranger' | 'rogue' | 'wizard' | 'warlock'

export type DamageElement = 'physical' | 'fire' | 'ice' | 'lightning' | 'poison' | 'pure'

/** One weapon's damage, by element: what HW2's `PlayerDamage` multiplies. */
export type WeaponDamage = ReadonlyArray<{ element: DamageElement; damage: number }>

export interface Hw2ClassBase {
  id: Hw2ClassId
  /** "Wizard" */
  label: string
  /**
   * AE's class closest to it, whose misc and shared skills, class icon and
   * colours the variants take: HW2's rogue is AE's thief.
   */
  aeTwin: string
  /**
   * The HW2 starting weapons (`tweak/items/equipment/equipment_start.inc`,
   * `Modifiers::DamageAdd`). HW2 skills deal a multiple of the weapon in hand;
   * AE classes hold none, so that multiple becomes flat damage against these.
   */
  mainhand: WeaponDamage
  offhand: WeaponDamage
}

export const HW2_CLASS_BASES: Readonly<Record<Hw2ClassId, Hw2ClassBase>> = {
  wizard: { id: 'wizard', label: 'Wizard', aeTwin: 'wizard', mainhand: [{ element: 'fire', damage: 14 }], offhand: [{ element: 'ice', damage: 35 }] },
  paladin: { id: 'paladin', label: 'Paladin', aeTwin: 'paladin', mainhand: [{ element: 'physical', damage: 17 }], offhand: [] },
  ranger: { id: 'ranger', label: 'Ranger', aeTwin: 'ranger', mainhand: [{ element: 'physical', damage: 18 }], offhand: [{ element: 'physical', damage: 30 }] },
  rogue: { id: 'rogue', label: 'Rogue', aeTwin: 'thief', mainhand: [{ element: 'physical', damage: 16 }], offhand: [{ element: 'physical', damage: 14 }] },
  warlock: {
    id: 'warlock',
    label: 'Warlock',
    aeTwin: 'warlock',
    mainhand: [
      { element: 'physical', damage: 9 },
      { element: 'poison', damage: 9 }
    ],
    offhand: []
  }
}

export interface Hw2Variant {
  /** `frost`: the class is `hw2_<base>_<id>` */
  id: string
  base: Hw2ClassId
  /** "Frost" */
  label: string
  /** skill file stems under HW2's `players/<base>/skills/`: the attack (Attack key) */
  attack: string
  /** Skill 1–3, in key order; the first is owned from the start */
  actives: readonly [string, string, string]
  /** bought in the shop's defence column */
  passives: readonly [string, string]
  /**
   * The main-hand weapon's element, where HW2 takes it from the weapon held:
   * the wizard's bolts. Its damage stays the starting weapon's.
   */
  element?: DamageElement
  /**
   * Talents (modifier-skill ids) the build leaves out. Of talents that block
   * each other, the first kept in file order stays and the rest go.
   */
  drop?: readonly string[]
}

export const HW2_VARIANTS: readonly Hw2Variant[] = [
  {
    id: 'frost',
    base: 'wizard',
    label: 'Frost',
    attack: 'wiz_arcane_bolt',
    actives: ['wiz_phase_shift', 'wiz_frost_nova', 'wiz_arc_lightning'],
    passives: ['wiz_master_elementalist', 'wiz_elemental_ward'],
    element: 'ice',
    drop: ['wiz_master_elementalist_fire', 'wiz_master_elementalist_lightning']
  }
]

/** `hw2-wizard`: the class mod a base class's variants form. */
export function hw2ClassModId(base: Hw2ClassId): string {
  return `hw2-${base}`
}

/** `hw2_wizard_frost`: a variant's AE class id. */
export function hw2VariantClassId(v: Hw2Variant): string {
  return `hw2_${v.base}_${v.id}`
}

export function hw2VariantsOf(base: Hw2ClassId): Hw2Variant[] {
  return HW2_VARIANTS.filter((v) => v.base === base)
}
