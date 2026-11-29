/**
 * How dangerous each Hammerwatch 2 monster is on HW2's own I–V ladder, for the
 * monster picker's threat badge (objects/monsterThreat.ts). One rating per
 * actor, in `tiers` order (custom/hw2/monsters.ts).
 *
 * Hand-rated (2026-11-28), not read off health: the act a monster first shows
 * up in (the highlands and coast, then thieves and the horde, then the Empire
 * and the archons, then the rot), nudged for damage, speed and stun-lock.
 */
import type { ThreatTier } from '../../objects/monsterThreat'

export const HW2_THREAT: Readonly<Record<string, readonly ThreatTier[]>> = {
  // beasts
  hw2_tick: [1, 1, 2],
  hw2_crab: [1, 1],
  hw2_bat: [1],
  hw2_snake_asp: [1],
  hw2_beetle_green: [1, 1, 2],
  hw2_beetle_green_ranged: [1],
  hw2_beetle_black: [1, 2, 3],
  hw2_beetle_black_ranged: [2],
  hw2_beetle_frost: [1, 2, 3],
  hw2_beetle_frost_ranged: [2],
  hw2_maggot_grub: [1],
  hw2_maggot_giant: [1, 2],
  hw2_maggot_giant_spiked: [2],
  hw2_maggot_devourer: [2],
  hw2_spider_hatchling: [1],
  hw2_spider_black: [2, 3],
  hw2_spider_white: [2, 3],
  hw2_spider_rotten: [2, 4],
  hw2_wasp: [1, 2, 3],
  hw2_wasp_rotten: [3],
  hw2_wolf_grey: [1, 1],
  hw2_wolf_black: [2, 2],
  hw2_wolf_demon: [3, 3],
  hw2_wolf_rotten: [4],
  hw2_worg: [3, 4],
  hw2_worg_rotten: [5],
  hw2_boar: [2, 3, 3],
  hw2_boar_rotten: [4, 4, 5],
  hw2_shambler_small: [3, 3],
  hw2_shambler_big: [4],
  hw2_shambler_rotten: [4, 5],
  hw2_troll_brute: [3, 4],
  hw2_troll_brute_rotten: [5],
  hw2_troll_shaman: [3, 4],
  hw2_troll_shaman_rotten: [5],
  hw2_troll_ruler: [4],
  hw2_troll_ruler_rotten: [5],

  // humans
  hw2_pirate_raider: [1, 2],
  hw2_pirate_scout: [1, 2],
  hw2_pirate_captain: [2],
  hw2_corsair_raider: [2],
  hw2_corsair_scout: [2],
  hw2_corsair_captain: [3],
  hw2_thief_bandit: [2, 2],
  hw2_thief_brute: [2, 3],
  hw2_thief_hunter: [2, 3],
  hw2_thief_mage: [2, 3],
  hw2_thief_chieftain: [3],
  hw2_empire_pikeman: [2, 3],
  hw2_empire_crossbowman: [2, 3],
  hw2_empire_sage: [2, 3],
  hw2_empire_footman: [3, 4],
  hw2_empire_defender: [3, 4],
  hw2_empire_sentry: [3, 4],
  hw2_empire_warlock: [3, 4],
  hw2_empire_templar: [5],

  // undead
  hw2_horde_crawler: [1],
  hw2_horde_warrior: [2, 2],
  hw2_horde_soldier: [2, 3],
  hw2_horde_ranger: [2, 3],
  hw2_horde_sorcerer: [2, 3],
  hw2_horde_necromancer: [3, 3],
  hw2_horde_guard: [3],
  hw2_archon_occultist: [4, 4],
  hw2_archon_punisher: [4, 4],
  hw2_archon_sniper: [4, 4],
  hw2_archon_wizard: [4, 4],
  hw2_archon_advocate: [5],
  hw2_rotten_crawler: [2],
  hw2_rotten_footman: [4],
  hw2_rotten_defender: [4],
  hw2_rotten_sentry: [4],
  hw2_rotten_warlock: [4],
  hw2_rotten_templar: [5],

  // other
  hw2_eye_of_confusion: [3],
  hw2_corrupt_vine: [3],
  hw2_wisp_fire: [3],
  hw2_wisp_ice: [3],
  hw2_wisp_lightning: [3]
}
