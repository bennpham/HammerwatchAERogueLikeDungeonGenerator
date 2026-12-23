/**
 * Hammerwatch 2 Classic: Tiers. One classic run (seven floors, the boss, then
 * the escape floor, as Castle) down the HW2 dungeon, in four tiers. Each tier
 * starts on its HW2 player preset and fights its own band of HW2 monsters,
 * mixed with AE ones, and its own bosses (common.ts).
 */

import { defaultDungeonBoss, defaultParameters, withGatewayLocks } from '../../../config/parameters'
import type { DungeonBoss, DungeonParameters, FloorMystery, WaveEntry } from '../../../config/parameters'
import { bossFight, floorBoss, floorTierAndDeathWaves } from '../../../config/presetHelpers'
import { deepLoot, escapePicks, midLoot, shallowLoot } from '../../../config/presetMystery'
import {
  HW2_DUNGEON,
  TIER_ESCAPE_SQUAD,
  TIER_THREATS,
  escapePool,
  hw2MysteryKit,
  musicFor,
  tierArenaWaves,
  hw2TierLobbies,
  tierPlayerTweaks
} from './common'
import type { Hw2Tier } from './common'

/** A floor boss, or a lineup of several by count; a squad when the fight starts and another when it dies. */
export interface FloorBossDef {
  floor: number
  boss: string | Readonly<Record<string, number>>
  start: WaveEntry[]
  death: WaveEntry[]
}

export interface ClassicTierDef {
  tier: Hw2Tier
  /** floors 1–7's pools */
  floors: readonly (readonly string[])[]
  /** the escape floor's monsters; battlements are added (`escapePool`) */
  escape: readonly string[]
  bossPool: readonly string[]
  floorBosses?: readonly FloorBossDef[]
}

/** `levelBoss` sized to the last floor that has one, as parameters.txt reads it back. */
export function levelBosses(defs: readonly FloorBossDef[]): DungeonBoss[] | undefined {
  if (defs.length === 0) return undefined
  const last = Math.max(...defs.map((d) => d.floor))
  const bosses = Array.from({ length: last + 1 }, () => defaultDungeonBoss())
  for (const d of defs) {
    const lineup = typeof d.boss === 'string' ? { [d.boss]: 1 } : { ...d.boss }
    const total = Object.values(lineup).reduce((a, b) => a + b, 0)
    // a lineup of several keeps its total as the count, as parameters.txt writes it back
    bosses[d.floor] = floorBoss(lineup, floorTierAndDeathWaves(d.start, d.death), total === 1 ? {} : { bossCount: total })
  }
  return bosses
}

/** Two plates a floor, the loot deepening with the floors, one on the escape floor. */
function tierMystery(tier: Hw2Tier, levels: number): { kit: ReturnType<typeof hw2MysteryKit>; levelMystery: FloorMystery[] } {
  const kit = hw2MysteryKit()
  const threats = TIER_THREATS[tier]
  const levelMystery = Array.from({ length: levels - 1 }, (_, i) => {
    const loot = i < 2 ? shallowLoot() : i < 5 ? midLoot() : deepLoot(['Damage upgrade II', 'Health upgrade II'])
    return kit.pick(2, loot, threats)
  })
  levelMystery.push(kit.pick(1, escapePicks(TIER_ESCAPE_SQUAD[tier])))
  return { kit, levelMystery }
}

export function classicTier(def: ClassicTierDef): DungeonParameters {
  const base = defaultParameters()
  const themes = [...HW2_DUNGEON]
  const { kit, levelMystery } = tierMystery(def.tier, themes.length)
  const params: DungeonParameters = {
    ...base,
    themes,
    floorMusic: [...musicFor(themes.slice(0, -1)), 'hw2_superbia_corrupt'],
    levelMonsters: [...def.floors.map((pool) => [...pool]), escapePool(def.escape)],
    mysteryButtons: kit.buttons,
    levelMystery,
    boss: {
      ...base.boss,
      fights: [
        bossFight({ theme: 'hw2_throne_room', bossPool: [...def.bossPool], waves: tierArenaWaves(def.tier), music: 'hw2_boss' })
      ]
    },
    lobbies: hw2TierLobbies(def.tier),
    playerTweaks: tierPlayerTweaks(def.tier)
  }
  const bosses = levelBosses(def.floorBosses ?? [])
  if (bosses !== undefined) params.levelBoss = bosses
  return withGatewayLocks(params)
}

export const CLASSIC_TIERS: readonly ClassicTierDef[] = [
  {
    tier: 1,
    // B1, the late floors reaching into B2; AE's late castle as company
    floors: [
      ['hw2_tick', 'hw2_bat', 'hw2_maggot_grub', 'hw2_rotten_crawler', 'skeleton_soldier', 'skeleton_archer'],
      ['hw2_crab', 'hw2_pirate_raider', 'hw2_pirate_scout', 'hw2_maggot_giant', 'slime', 'skeleton_ranger'],
      ['hw2_horde_crawler', 'hw2_spider_hatchling', 'hw2_pirate_captain', 'skeleton_lich', 'wisp#3', 'eye'],
      ['hw2_wolf_grey', 'hw2_beetle_green', 'hw2_beetle_black', 'hw2_wasp#0', 'mb_tick', 'tick_gold'],
      ['hw2_snake_asp', 'hw2_wolf_black', 'hw2_beetle_green_ranged', 'hw2_spider_black#0', 'mb_maggot', 'wisp'],
      ['hw2_thief_bandit', 'hw2_thief_hunter', 'hw2_thief_mage', 'mb_skeleton_guard#0', 'mb_eye', 'skeleton_soldier'],
      ['hw2_horde_warrior', 'hw2_horde_ranger', 'hw2_empire_crossbowman', 'mb_wizard', 'mb_doomspawner', 'skeleton_lich']
    ],
    escape: ['hw2_wolf_grey', 'hw2_pirate_scout', 'bat', 'wisp#3', 'hw2_horde_ranger', 'tower_static_frost', 'tower_static_frost', 'mb_eye'],
    bossPool: ['hw2_sinkage', 'hw2_barrington', 'boss_lich', 'boss_krilith']
  },
  {
    tier: 2,
    // B2, the late floors reaching into B3; AE mini-bosses and towers
    floors: [
      ['hw2_thief_bandit', 'hw2_thief_brute', 'hw2_wolf_black', 'hw2_pirate_captain', 'mb_tick', 'skeleton_soldier'],
      ['hw2_corsair_raider', 'hw2_corsair_scout', 'hw2_crab#1', 'hw2_maggot_devourer', 'mb_maggot', 'slime'],
      ['hw2_horde_warrior', 'hw2_horde_soldier', 'hw2_horde_necromancer', 'hw2_spider_white', 'skeleton_lich', 'tower_nova'],
      ['hw2_wolf_demon', 'hw2_boar', 'hw2_beetle_frost', 'hw2_beetle_black_ranged', 'mb_eye', 'tick_gold'],
      ['hw2_empire_pikeman', 'hw2_empire_crossbowman', 'hw2_empire_sage', 'hw2_wisp_ice', 'mb_skeleton_guard#0', 'wisp#3'],
      ['hw2_thief_mage', 'hw2_thief_hunter', 'hw2_thief_chieftain', 'hw2_spider_black', 'mb_wizard', 'tower_laser'],
      ['hw2_worg', 'hw2_troll_brute', 'hw2_archon_sniper', 'hw2_horde_sorcerer', 'mb_doomspawner', 'tower_nova_frost']
    ],
    escape: ['hw2_wolf_demon', 'hw2_corsair_scout', 'hw2_wisp_fire', 'skeleton_runner', 'mb_eye', 'tower_static_frost', 'tower_static_frost', 'tower_static_frost'],
    bossPool: ['hw2_barrington', 'hw2_dace_arden', 'hw2_shock_widow', 'boss_golem']
  },
  {
    tier: 3,
    // B3, the late floors reaching into B4; AE mini-bosses en masse, two AE bosses holding floors
    floors: [
      ['hw2_empire_footman', 'hw2_empire_defender', 'hw2_troll_brute', 'hw2_wolf_rotten', 'mb_skeleton_guard#0', 'mb_tick'],
      ['hw2_shambler_small', 'hw2_corsair_captain', 'hw2_spider_rotten', 'hw2_wasp_rotten', 'mb_maggot', 'mb_shaftlocke_maggot'],
      ['hw2_archon_occultist', 'hw2_archon_punisher', 'hw2_horde_guard', 'hw2_wisp_lightning', 'mb_eye', 'skeleton_lich'],
      ['hw2_worg', 'hw2_troll_shaman', 'hw2_troll_ruler', 'hw2_boar_rotten', 'mb_bat', 'mb_ice_troll'],
      ['hw2_eye_of_confusion', 'hw2_wisp_fire', 'hw2_wisp_ice', 'hw2_shambler_big', 'mb_wizard', 'mb_sharpshooter'],
      ['hw2_thief_chieftain', 'hw2_empire_sentry', 'hw2_empire_warlock', 'hw2_archon_wizard', 'mb_templar', 'mb_shaftlocke_wizard'],
      ['hw2_rotten_footman', 'hw2_rotten_sentry', 'hw2_archon_sniper', 'hw2_empire_templar', 'mb_doomspawner', 'mb_mummy']
    ],
    escape: ['hw2_worg', 'hw2_wisp_lightning', 'hw2_archon_sniper', 'hw2_empire_sentry', 'mb_eye', 'tower_static_frost', 'tower_static_frost', 'tower_static_frost'],
    bossPool: ['hw2_shock_widow', 'hw2_dace_arden', 'hw2_malgar'],
    floorBosses: [
      { floor: 3, boss: 'boss_golem', start: [['hw2_troll_brute', 2]], death: [['hw2_worg', 2]] },
      { floor: 6, boss: 'hw2_blight', start: [['hw2_rotten_footman', 4]], death: [['hw2_rotten_sentry', 3]] }
    ]
  },
  {
    tier: 4,
    // B4, AE mini-bosses as packs and AE bosses holding five floors
    floors: [
      ['hw2_rotten_footman', 'hw2_rotten_defender', 'hw2_rotten_sentry', 'hw2_troll_brute_rotten', 'mb_skeleton_guard#0', 'mb_wizard'],
      ['hw2_shambler_rotten', 'hw2_spider_rotten', 'hw2_wasp_rotten', 'hw2_boar_rotten', 'mb_maggot', 'mb_doomspawner'],
      ['hw2_rotten_warlock', 'hw2_rotten_templar', 'hw2_horde_guard', 'hw2_archon_advocate', 'mb_eye', 'skeleton_lich'],
      ['hw2_worg_rotten', 'hw2_troll_shaman_rotten', 'hw2_troll_ruler_rotten', 'hw2_worg#1', 'mb_ice_troll', 'mb_bat'],
      ['hw2_empire_templar', 'hw2_empire_defender#1', 'hw2_empire_footman#1', 'hw2_eye_of_confusion', 'mb_templar', 'mb_sharpshooter'],
      ['hw2_archon_advocate', 'hw2_archon_punisher#1', 'hw2_archon_wizard#1', 'hw2_troll_ruler', 'mb_shaftlocke_wizard', 'mb_mummy'],
      ['hw2_rotten_templar', 'hw2_empire_templar', 'hw2_shambler_rotten', 'hw2_troll_ruler_rotten', 'mb_doomspawner', 'mb_wizard']
    ],
    escape: ['hw2_worg_rotten', 'hw2_rotten_sentry', 'hw2_archon_sniper#1', 'hw2_wolf_rotten', 'mb_eye', 'tower_static_frost', 'tower_static_frost', 'tower_static_frost'],
    bossPool: ['hw2_judge_supreme', 'hw2_blight', 'hw2_doombringer'],
    floorBosses: [
      { floor: 1, boss: 'boss_knight', start: [['hw2_rotten_footman', 4]], death: [['hw2_rotten_sentry', 2]] },
      { floor: 2, boss: 'boss_lich', start: [['hw2_rotten_warlock', 2]], death: [['hw2_rotten_crawler', 8]] },
      { floor: 3, boss: 'boss_warden', start: [['hw2_worg_rotten', 2]], death: [['hw2_troll_brute_rotten', 1]] },
      { floor: 4, boss: 'boss_krilith', start: [['hw2_empire_footman', 3]], death: [['hw2_empire_sentry', 2]] },
      { floor: 5, boss: 'boss_wraith', start: [['hw2_archon_sniper', 2]], death: [['hw2_archon_occultist', 2]] }
    ]
  }
]

/** The tiers' names in the dialog, after the HW2 player presets they start on. */
export const TIER_LABELS: Readonly<Record<Hw2Tier, string>> = {
  1: 'Tier 1: Starting characters',
  2: 'Tier 2: Level 10',
  3: 'Tier 3: Halfway (level 25)',
  4: 'Tier 4: Endgame (level 50)'
}
