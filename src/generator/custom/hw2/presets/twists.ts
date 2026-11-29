/**
 * Hammerwatch 2 Classic: HW2 twists. The four stock classics as they ship
 * (themes, music, lobbies, plates, the escape floor), with HW2 monsters added
 * to every floor and HW2 bosses to the arena, each on its own tier's player
 * preset and gold (common.ts).
 *
 * `campaignPresetById` is read only inside `build()`: config/presets.ts
 * imports this file, so it may not be read while the modules load.
 */

import { campaignPresetById } from '../../../config/presets'
import type { BossFight, BossWave, DungeonParameters } from '../../../config/parameters'
import { TIER_GOLD, escapePool, tierArenaWaves, tierPlayerTweaks } from './common'
import type { Hw2Tier } from './common'

export interface TwistDef {
  /** the stock classic's id */
  stock: string
  tier: Hw2Tier
  /** HW2 monsters for each floor's pool, the escape floor's last */
  adds: readonly (readonly string[])[]
  /** HW2 bosses the arena may roll too */
  bosses: readonly string[]
}

/** A stock wave tier with the tier's first HW2 squad of the same wave beside it. */
function withSquad(wave: BossWave, hw2: BossWave): BossWave {
  const [key] = hw2.monsters
  if (wave.monsters.includes(key)) return wave
  return { ...wave, monsters: [...wave.monsters, key], monsterMax: { ...wave.monsterMax, [key]: hw2.monsterMax[key] } }
}

function twistFight(fight: BossFight, def: TwistDef): BossFight {
  const hw2 = tierArenaWaves(def.tier)
  const arena = fight.arena
  return {
    ...fight,
    arena: {
      ...arena,
      bossPool: [...arena.bossPool, ...def.bosses.filter((b) => !arena.bossPool.includes(b))],
      waves: arena.waves.map((wave, i) => (i < hw2.length ? withSquad(wave, hw2[i]) : wave))
    }
  }
}

export function twist(def: TwistDef): DungeonParameters {
  const base = campaignPresetById(def.stock)!.build()
  if (def.adds.length !== base.levels) throw new Error(`${def.stock}: ${def.adds.length} floors of HW2 monsters for ${base.levels} floors`)
  const last = base.levels - 1
  const gold = TIER_GOLD[def.tier]
  return {
    ...base,
    levelMonsters: base.levelMonsters.map((pool, i) =>
      i === last
        ? // the escape floor keeps its battlement share as it grows
          escapePool([...pool.filter((k) => k !== 'tower_battlement_empty'), ...def.adds[i]])
        : [...pool, ...def.adds[i]]
    ),
    boss: { ...base.boss, fights: base.boss.fights.map((f) => twistFight(f, def)) },
    lobbies: base.lobbies.map((l, i) => ({ ...l, startingGold: gold[Math.min(i, gold.length - 1)] })),
    playerTweaks: tierPlayerTweaks(def.tier)
  }
}

export const TWISTS: readonly TwistDef[] = [
  {
    stock: 'castle',
    tier: 1,
    // B1, reaching into B2 on the arcane and chamber floors
    adds: [
      ['hw2_tick', 'hw2_bat', 'hw2_maggot_grub'],
      ['hw2_rotten_crawler', 'hw2_crab', 'hw2_pirate_raider'],
      ['hw2_pirate_scout', 'hw2_horde_crawler', 'hw2_spider_hatchling'],
      ['hw2_pirate_captain', 'hw2_wolf_grey', 'hw2_beetle_black'],
      ['hw2_wasp#0', 'hw2_beetle_green_ranged', 'hw2_snake_asp'],
      ['hw2_wolf_black', 'hw2_thief_bandit', 'hw2_maggot_giant'],
      ['hw2_horde_warrior', 'hw2_thief_mage', 'hw2_empire_crossbowman'],
      ['hw2_wolf_grey', 'hw2_pirate_scout', 'hw2_horde_ranger']
    ],
    bosses: ['hw2_sinkage', 'hw2_barrington']
  },
  {
    stock: 'desert',
    tier: 2,
    // the desert's own kind: beetles, wasps, snakes and spiders, then the coast's raiders
    adds: [
      ['hw2_beetle_green', 'hw2_beetle_black', 'hw2_wasp'],
      ['hw2_snake_asp', 'hw2_spider_black', 'hw2_beetle_frost'],
      ['hw2_pirate_raider', 'hw2_pirate_captain', 'hw2_corsair_scout'],
      ['hw2_corsair_raider', 'hw2_thief_bandit', 'hw2_wasp_rotten'],
      ['hw2_spider_white', 'hw2_maggot_devourer', 'hw2_wolf_demon'],
      ['hw2_beetle_black_ranged', 'hw2_beetle_frost_ranged', 'hw2_corsair_captain'],
      ['hw2_wasp', 'hw2_corsair_scout', 'hw2_beetle_green_ranged']
    ],
    bosses: ['hw2_dace_arden', 'hw2_shock_widow']
  },
  {
    stock: 'shaftlocke',
    tier: 3,
    // the horde in the prison and crypt, trolls in the mines, archons in the archives, the empire in the chambers
    adds: [
      ['hw2_horde_soldier', 'hw2_horde_warrior', 'hw2_wolf_rotten'],
      ['hw2_horde_necromancer', 'hw2_horde_sorcerer', 'hw2_troll_brute'],
      ['hw2_horde_guard', 'hw2_spider_rotten', 'hw2_wisp_lightning'],
      ['hw2_archon_occultist', 'hw2_archon_punisher', 'hw2_shambler_small'],
      ['hw2_troll_shaman', 'hw2_worg', 'hw2_boar_rotten'],
      ['hw2_archon_sniper', 'hw2_archon_wizard', 'hw2_eye_of_confusion'],
      ['hw2_empire_footman', 'hw2_empire_sentry', 'hw2_empire_templar'],
      ['hw2_worg', 'hw2_archon_sniper', 'hw2_wisp_ice']
    ],
    bosses: ['hw2_malgar', 'hw2_shock_widow']
  },
  {
    stock: 'bonus',
    tier: 4,
    // the rot through every bonus tileset, the templars and advocates last
    adds: [
      ['hw2_rotten_footman', 'hw2_rotten_crawler', 'hw2_rotten_sentry'],
      ['hw2_rotten_defender', 'hw2_rotten_warlock', 'hw2_troll_brute_rotten'],
      ['hw2_rotten_templar', 'hw2_shambler_rotten', 'hw2_worg_rotten'],
      ['hw2_archon_advocate', 'hw2_empire_templar', 'hw2_troll_shaman_rotten'],
      ['hw2_troll_ruler_rotten', 'hw2_rotten_templar', 'hw2_archon_wizard#1'],
      ['hw2_worg_rotten', 'hw2_rotten_sentry', 'hw2_wolf_rotten']
    ],
    bosses: ['hw2_judge_supreme', 'hw2_blight']
  }
]

export const TWIST_LABELS: Readonly<Record<string, string>> = {
  castle: 'Castle (HW2 twist)',
  desert: 'Desert (HW2 twist)',
  shaftlocke: 'Shaftlocke Tower (HW2 twist)',
  bonus: 'Bonus Gauntlet (HW2 twist)'
}

export const TWIST_BLURBS: Readonly<Record<string, string>> = {
  castle:
    'Castle Hammerwatch as it ships, with pirates, beetles, grey wolves and the first horde on every floor, and Sinkage or Barrington joining the arena’s bosses.',
  desert:
    'The Temple of the Sun as it ships, with HW2’s beetles, wasps, snakes and spiders, then pirates and corsairs, and Dace Arden or Shock Widow joining Anubis and the worm.',
  shaftlocke:
    'Shaftlocke Tower as it ships, with the horde in the prison and crypt, trolls in the mines, archons in the archives and the empire in the chambers. Malgar or Shock Widow joins the Shaftlocke bosses.',
  bonus:
    'The bonus tilesets as they ship, overrun by the rot: rotten undead, beasts and trolls, then templars and archon advocates. Judge Supreme or Blight joins the arena’s bosses.'
}
