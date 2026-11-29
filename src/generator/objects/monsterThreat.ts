/**
 * How dangerous each monster is, I (green) to V (red), for the monster pool
 * picker's threat badge. Display only: nothing here reaches generation.
 *
 * Each game is rated on its own ladder (the user's call, 2026-11-28): an AE
 * monster against AE's roster, a Hammerwatch 2 one against HW2's
 * (custom/hw2/threat.ts), since HW2's characters hit far harder.
 *
 * Hand-rated, not read off health. First by the act a monster first shows up
 * in (I Act 1's vermin, II Act 2, III Act 3, IV Act 4 and late threats, V
 * mini-bosses), then nudged for damage, speed and stun-lock. The user's
 * anchors: bats, ticks, slugs and slimes are I (slimes appear late but are
 * "weak as hell"), as are the bonus floors' ghosts and demons; every skeleton
 * is at least II (they hit harder, and Castle shows none before Act 2).
 *
 * A rating list holds one value per CREATURE tier, in `tiers` order: a spawner
 * takes its type's strongest creature, so it needs none. A spawner-only type
 * (the maggot cyst, the doomspawner) rates its spawner.
 */
import { HW2_THREAT } from '../custom/hw2/threat'
import { familyMembers, isSpawnerPath } from './monsterTypes'
import type { FloorPoolEntry, MonsterTypeDef } from './monsterTypes'

export type ThreatTier = 1 | 2 | 3 | 4 | 5

export const MONSTER_THREAT: Readonly<Record<string, readonly ThreatTier[]>> = {
  // --- Undead ---------------------------------------------------------------
  skeleton_warrior: [2, 2, 3],
  skeleton_soldier: [2, 3, 3],
  skeleton_archer: [2, 3],
  skeleton_ranger: [3],
  skeleton_runner: [2],
  skeleton_lich: [3, 3, 4, 4],
  ghost: [3, 3, 3, 3, 3],
  ancient_ghost: [4],
  skull: [2, 3],

  // --- Beasts ---------------------------------------------------------------
  bat: [1, 1, 2],
  tick: [1, 1, 2],
  tick_gold: [1, 1],
  tick_exploding: [2, 2],
  maggot: [1, 1, 2],
  maggot_spiky: [2],
  spider: [2, 2],
  scorpion: [3],
  troll_cave: [3, 3],
  troll_ice: [4, 4],

  // --- Aberrations ----------------------------------------------------------
  eye: [2, 3],
  wisp: [2, 3, 3, 4],
  slime: [1],
  slime_blood: [1],
  gargoyle: [3, 4],
  elemental_ice: [3, 4],

  // --- Towers ---------------------------------------------------------------
  flower_small: [1],
  flower_eater: [2],
  flower_blood: [3],
  flower_bloodrose: [3],
  tower_nova_ice: [2],
  tower_nova_frost: [3],
  tower_nova_fire: [3],
  tower_laser_fire: [3],
  tower_laser_ice: [3],
  tower_laser_drain: [3],
  tower_battlement_archer: [2],
  tower_battlement_archer_elite: [3],
  tower_battlement_archer_desert: [3],
  tower_battlement_empty: [1],
  tower_static_frost: [1],
  tower_ballista_javelin: [3],
  tower_ballista_splitshot: [3],
  tower_ballista_trapper: [3],
  tower_beamo: [4],
  banner_bloodlust: [2],
  banner_drain: [2],
  banner_healing: [2],
  banner_protection: [2],

  // --- Shaftlocke Tower -----------------------------------------------------
  prison_warrior: [2, 2, 3],
  prison_archer: [2],
  armory_warrior: [2, 3, 3],
  armory_archer: [3],
  skeleton_footman: [2, 3, 3],
  skeleton_sentry: [3],
  skeleton_lancer: [3],
  skeleton_defender: [4],
  shaftlocke_lich: [3, 3, 4, 4],
  battlemage: [4],
  trapper: [3],
  crawler: [2],
  guardian: [3],
  bannerman_bloodlust: [2],
  bannerman_drain: [2],
  bannerman_healing: [2],
  bannerman_protection: [2],
  shaftlocke_maggot: [1, 1, 2],
  shaftlocke_maggot_spiky: [2],
  maggot_cyst: [2],

  // --- Temple of the Sun ----------------------------------------------------
  temple_warrior: [2, 2, 3],
  temple_soldier: [2, 3, 3],
  temple_archer: [3],
  mummy: [2, 2, 3],
  mummy_guard: [3],
  mummy_mage: [3, 4],
  // ice, fire (its daze inverts your controls), healer, beam
  mummy_lich: [4, 4, 3, 4],
  beheaded_kamikaze: [3],

  // --- Mini-bosses ----------------------------------------------------------
  mb_tick: [4],
  mb_maggot: [4],
  mb_bat: [4],
  mb_eye: [5],
  mb_skeleton_guard: [4, 5],
  mb_sharpshooter: [4, 5],
  mb_wizard: [5],
  mb_templar: [5],
  mb_mummy: [4],
  mb_ice_troll: [5],
  mb_doomspawner: [5],
  mb_shaftlocke_wizard: [5],
  mb_shaftlocke_guard: [4],
  mb_shaftlocke_maggot: [4],

  // --- Bodyguards -----------------------------------------------------------
  knight_guard: [3],
  knight_guard_skeleton: [2, 2],
  knight_guard_archer: [2],
  knight_guard_lich: [3, 3, 4],
  lich_guard_lich: [3],
  lich_guard_skeleton: [2],
  lich_mirror: [1],
  krilith_frost_guard: [4],
  anubis_mummy_wizard: [3],
  pillar_fire: [3],
  vampire_thrall: [3, 4],
  vampire_bat: [2],
  eye_add: [1, 2, 2, 3],

  // --- Bonus ----------------------------------------------------------------
  // both die in one hit ("vaporized easily")
  bonus_ghost: [1],
  bonus_demon: [1],

  ...HW2_THREAT
}

/** The tier indexes a type's rating list covers: its creatures, or every tier of a spawner-only type. */
export function ratedTierIndexes(type: MonsterTypeDef): number[] {
  const creatures = type.tiers.map((_, i) => i).filter((i) => !isSpawnerPath(type.tiers[i]))
  return creatures.length > 0 ? creatures : type.tiers.map((_, i) => i)
}

/** One actor's threat: a rated tier's own value, a spawner its type's strongest. Undefined when unrated. */
export function actorThreat(type: MonsterTypeDef, tier: number): ThreatTier | undefined {
  const ratings = MONSTER_THREAT[type.id]
  if (ratings === undefined || tier < 0 || tier >= type.tiers.length) return undefined
  const at = ratedTierIndexes(type).indexOf(tier)
  if (at >= 0) return ratings[at]
  return ratings.reduce<ThreatTier>((a, b) => (b > a ? b : a), 1)
}

export interface ThreatRange {
  min: ThreatTier
  max: ThreatTier
}

function span(values: readonly (ThreatTier | undefined)[]): ThreatRange | undefined {
  const known = values.filter((v): v is ThreatTier => v !== undefined)
  if (known.length === 0) return undefined
  return {
    min: known.reduce((a, b) => (b < a ? b : a)),
    max: known.reduce((a, b) => (b > a ? b : a))
  }
}

/** The tiers a rolled entry can land on: Monster.createRolled starts at 1 and climbs to the last. */
function rolledThreats(type: MonsterTypeDef): (ThreatTier | undefined)[] {
  const n = type.tiers.length
  const out: (ThreatTier | undefined)[] = []
  for (let tier = Math.min(1, n - 1); tier < n; tier++) out.push(actorThreat(type, tier))
  return out
}

/**
 * A picker row's threat: a pinned actor's own, a rolled type's range over the
 * tiers its roll can land on, a family's over its members' rolls.
 */
export function floorPoolThreat(entry: FloorPoolEntry): ThreatRange | undefined {
  if (entry.family) return span(familyMembers(entry.family).flatMap(rolledThreats))
  if (entry.role === 'rolled') return span(rolledThreats(entry.type))
  if (entry.tier === undefined) return undefined
  return span([actorThreat(entry.type, entry.tier)])
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V'] as const

export function romanNumeral(t: ThreatTier): string {
  return ROMAN[t - 1]
}

/** `II` for one tier, `I–III` for a range. */
export function threatLabel(range: ThreatRange): string {
  return range.min === range.max ? romanNumeral(range.max) : `${romanNumeral(range.min)}–${romanNumeral(range.max)}`
}
