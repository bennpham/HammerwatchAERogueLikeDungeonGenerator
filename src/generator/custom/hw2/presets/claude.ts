/**
 * Hammerwatch 2's Claude Generated presets: five dungeon runs and four
 * open-world ones, each built round one idea and starting on its tier's HW2
 * player preset (common.ts).
 *
 * The islands keep to the open-world family's safe limits
 * (config/worldCampaignPresets.ts): 256 tiles or smaller, a camp hub, the
 * default safe radius and no plateaus. They carry at most one boss, except
 * Bounty Isles: its bosses are the point, and each takes its own site
 * (world/objectives.ts `bossSiteIndexes`), as the World tab's Monster island.
 *
 * No timer here goes with Malgar or Doombringer: Malgar opens invisible and
 * untargetable, Doombringer is a long grind, and a clock runs out on either
 * (the user, 2026-12-16).
 */

import { withGatewayLocks } from '../../../config/parameters'
import type { DungeonParameters } from '../../../config/parameters'
import type { WorldDef } from '../../../world/options'
import {
  B,
  L,
  W,
  actOrder,
  bossFight,
  buttonLocks,
  campaign,
  island
} from '../../../config/presetHelpers'
import { deepLoot, midLoot, shallowLoot } from '../../../config/presetMystery'
import type { MysteryPicks } from '../../../config/presetMystery'
import { levelBosses } from './classic'
import type { FloorBossDef } from './classic'
import { hw2MysteryKit, tierArenaWaves, tierLobbies, tierPlayerTweaks } from './common'
import type { Hw2Tier } from './common'

/** Plates on every floor: two each, the loot deepening, the squads `threats`. */
function plates(levels: number, threats: MysteryPicks): Pick<DungeonParameters, 'mysteryButtons' | 'levelMystery'> {
  const kit = hw2MysteryKit()
  return {
    mysteryButtons: kit.buttons,
    levelMystery: Array.from({ length: levels }, (_, i) => {
      const depth = i / Math.max(1, levels - 1)
      const loot = depth < 0.34 ? shallowLoot() : depth < 0.67 ? midLoot() : deepLoot(['Damage upgrade II', 'Health upgrade II'])
      return kit.pick(2, loot, threats)
    })
  }
}

/** An arena: one boss drawn from `bosses`, or every boss of `lineup` at once. */
interface ArenaDef {
  theme: string
  bosses: string[]
  music: string
  lineup?: Readonly<Record<string, number>>
}

/** `arena`'s fight on `tier`'s waves. */
function arenaFight(tier: Hw2Tier, arena: ArenaDef): ReturnType<typeof bossFight> {
  const base = { theme: arena.theme, waves: tierArenaWaves(tier), music: arena.music }
  if (arena.lineup === undefined) return bossFight({ ...base, bossPool: [...arena.bosses] })
  // bossCount kept at the lineup's total, as parameters.txt writes it back (stock Boss Rush)
  const total = Object.values(arena.lineup).reduce((a, b) => a + b, 0)
  return bossFight({ ...base, bossSelection: 'lineup', bossLineup: { ...arena.lineup }, bossCount: total })
}

/** A dungeon run on `tier`: one lobby, the floors, the boss-prep lobby, the arena. */
function dungeonRun(tier: Hw2Tier, levels: number, overrides: Partial<DungeonParameters>, arena: ArenaDef): DungeonParameters {
  return withGatewayLocks(
    campaign(levels, {
      levelOrder: actOrder(levels),
      lobbies: tierLobbies(tier),
      playerTweaks: tierPlayerTweaks(tier),
      boss: { enabled: true, fights: [arenaFight(tier, arena)] },
      ...overrides
    })
  )
}

// --- Boss Hunt ------------------------------------------------------------------

/**
 * An Endgame party against a boss on every floor: AE's bosses first, which it
 * cuts down fast, then HW2's, which hit back, and Blight on the last. Doombringer
 * waits in the arena.
 */
function bossHunt(): DungeonParameters {
  const hunt: FloorBossDef[] = [
    { floor: 0, boss: 'boss_knight', start: [['hw2_rotten_footman', 4]], death: [['hw2_rotten_sentry', 2]] },
    { floor: 1, boss: 'boss_lich', start: [['hw2_rotten_warlock', 2]], death: [['hw2_rotten_crawler', 8]] },
    { floor: 2, boss: 'boss_krilith', start: [['hw2_wisp_ice', 3]], death: [['hw2_troll_brute', 1]] },
    { floor: 3, boss: 'boss_wraith', start: [['hw2_archon_occultist', 2]], death: [['hw2_archon_sniper', 2]] },
    { floor: 4, boss: 'hw2_sinkage', start: [['hw2_corsair_raider', 4]], death: [['hw2_corsair_captain', 1]] },
    { floor: 5, boss: 'hw2_shock_widow', start: [['hw2_spider_rotten', 4]], death: [['hw2_spider_black', 3]] },
    { floor: 6, boss: 'hw2_dace_arden', start: [['hw2_thief_hunter', 4]], death: [['hw2_thief_chieftain', 1]] },
    { floor: 7, boss: 'hw2_malgar', start: [['hw2_horde_guard', 1]], death: [['hw2_horde_necromancer', 2]] },
    { floor: 8, boss: 'hw2_judge_supreme', start: [['hw2_empire_templar', 1]], death: [['hw2_rotten_templar', 1]] },
    { floor: 9, boss: 'hw2_blight', start: [['hw2_rotten_footman', 4]], death: [['hw2_troll_ruler_rotten', 1]] }
  ]
  const levels = hunt.length
  return dungeonRun(
    4,
    levels,
    {
      themes: ['armory', 'archives', 'cave_crystal', 'crypt', 'hw2_sewer', 'hw2_cave_dark', 'hw2_thieves_tower', 'hw2_crypt', 'hw2_throne_room', 'hw2_obsidian'],
      levelMonsters: [
        ['mb_skeleton_guard#0', 'mb_wizard', 'hw2_rotten_footman', 'hw2_rotten_defender'],
        ['mb_eye', 'mb_doomspawner', 'hw2_rotten_warlock', 'hw2_rotten_sentry'],
        ['mb_ice_troll', 'mb_bat', 'hw2_troll_brute_rotten', 'hw2_wolf_rotten'],
        ['mb_shaftlocke_wizard', 'mb_templar', 'hw2_archon_advocate', 'hw2_shambler_rotten'],
        ['mb_maggot', 'hw2_corsair_raider', 'hw2_corsair_scout', 'hw2_boar_rotten'],
        ['mb_bat', 'hw2_worg_rotten', 'hw2_spider_rotten', 'hw2_troll_shaman_rotten'],
        ['mb_sharpshooter', 'hw2_thief_chieftain', 'hw2_empire_templar', 'hw2_archon_punisher#1'],
        ['mb_eye', 'hw2_horde_guard', 'hw2_rotten_templar', 'hw2_shambler_rotten'],
        ['mb_wizard', 'hw2_empire_templar', 'hw2_rotten_templar', 'hw2_troll_ruler_rotten'],
        ['mb_doomspawner', 'hw2_archon_advocate', 'hw2_troll_ruler_rotten', 'hw2_rotten_warlock']
      ],
      // HW2's soundtrack throughout, the AE-themed floors too (armory, archives, crystal cave, crypt)
      floorMusic: ['hw2_castle_city_night', 'hw2_church', 'hw2_cave_variant', 'hw2_corrupted_maze', 'hw2_sewers', 'hw2_caves_dark', 'hw2_thieves_tower', 'hw2_crypt', 'hw2_superbia_dungeon', 'hw2_boss'],
      levelBoss: levelBosses(hunt),
      // a button on every floor too, so the way on needs the boss dead and the floor searched
      levelLock: buttonLocks(Array.from({ length: levels }, () => 1))
    },
    { theme: 'hw2_obsidian', bosses: ['hw2_doombringer'], music: 'hw2_boss' }
  )
}

// --- Pandemonium ----------------------------------------------------------------

/**
 * A tier's lobbies at half as much gold again: a run of boss packs costs more
 * potions and upgrades than a run of single bosses. Gold stays a multiple of 500.
 */
function richLobbies(tier: Hw2Tier): ReturnType<typeof tierLobbies> {
  return tierLobbies(tier).map((l) => ({ ...l, startingGold: Math.round((l.startingGold * 1.5) / 500) * 500 }))
}

/**
 * Stock Pandemonium on an Endgame party: every floor a pack of bosses at once,
 * AE's and HW2's together (Dace Arden with three of AE's Knights), then six in
 * the arena with Judge Supreme at their head. No clock anywhere, so Malgar
 * may come (the user: fine without a timer). Doombringer can't share an arena.
 */
function pandemonium(): DungeonParameters {
  const packs: FloorBossDef[] = [
    { floor: 0, boss: { hw2_sinkage: 1, boss_lich: 2 }, start: [['hw2_corsair_raider', 4]], death: [['hw2_corsair_captain', 2]] },
    { floor: 1, boss: { hw2_dace_arden: 1, boss_knight: 3 }, start: [['hw2_thief_hunter', 3]], death: [['hw2_thief_chieftain', 1]] },
    { floor: 2, boss: { hw2_shock_widow: 1, boss_seeress: 1, boss_eye: 1 }, start: [['hw2_spider_rotten', 4]], death: [['hw2_spider_black', 3]] },
    { floor: 3, boss: { hw2_barrington: 1, hw2_malgar: 1, boss_warden: 1, boss_golem: 1 }, start: [['hw2_empire_templar', 1]], death: [['hw2_empire_sentry', 2]] },
    { floor: 4, boss: { hw2_blight: 1, boss_vampire: 1, boss_wraith: 1 }, start: [['hw2_rotten_footman', 4]], death: [['hw2_rotten_templar', 1]] },
    { floor: 5, boss: { hw2_judge_supreme: 1, boss_anubis: 1, boss_krilith: 1 }, start: [['hw2_archon_occultist', 2]], death: [['hw2_archon_advocate', 1]] }
  ]
  const levels = packs.length
  return dungeonRun(
    4,
    levels,
    {
      foodMultiplier: 1.6,
      themes: ['hw2_sewer', 'armory', 'hw2_cave_dark', 'hw2_thieves_tower', 'hw2_crypt', 'hw2_throne_room'],
      levelMonsters: [
        ['hw2_corsair_raider', 'hw2_corsair_captain', 'hw2_rotten_crawler', 'skeleton_lich'],
        ['hw2_thief_chieftain', 'hw2_thief_hunter', 'mb_skeleton_guard#0', 'hw2_empire_templar'],
        ['hw2_spider_rotten', 'hw2_worg_rotten', 'mb_bat', 'hw2_troll_shaman_rotten'],
        ['hw2_empire_templar', 'hw2_empire_defender#1', 'mb_templar', 'hw2_archon_punisher#1'],
        ['hw2_rotten_footman', 'hw2_rotten_warlock', 'hw2_shambler_rotten', 'mb_doomspawner'],
        ['hw2_rotten_templar', 'hw2_archon_advocate', 'hw2_troll_ruler_rotten', 'mb_wizard']
      ],
      floorMusic: ['hw2_sewers', 'hw2_castle_city_night', 'hw2_spider_cave', 'hw2_thieves_tower', 'hw2_crypt', 'hw2_superbia_dungeon'],
      levelBoss: levelBosses(packs),
      lobbies: richLobbies(4),
      ...plates(levels, [['Rot bloom', 3], ['Archon court', 2], ['Troll hunt', 2], ['Lich council', 2], ['Death orbs', 2]])
    },
    // the finale: Judge Supreme and the crew the floors brought, two Knights at their side
    {
      theme: 'hw2_obsidian',
      bosses: [],
      music: 'hw2_boss',
      lineup: { hw2_judge_supreme: 1, hw2_dace_arden: 1, hw2_barrington: 1, hw2_sinkage: 1, boss_knight: 2 }
    }
  )
}

// --- Pirate Cove ----------------------------------------------------------------

/** Commodore Sinkage's crew in the sewers and sea caves; Dace Arden waits at the end. */
function pirateCove(): DungeonParameters {
  const levels = 6
  return dungeonRun(
    2,
    levels,
    {
      themes: ['hw2_sewer', 'hw2_sewer', 'hw2_cave_light', 'hw2_cave_light', 'hw2_cave_dark', 'hw2_cave_dark'],
      levelMonsters: [
        ['hw2_crab', 'hw2_pirate_raider', 'hw2_pirate_scout', 'bat', 'tick'],
        ['hw2_crab#1', 'hw2_pirate_raider', 'hw2_pirate_captain', 'slime', 'maggot'],
        ['hw2_pirate_captain', 'hw2_corsair_scout', 'hw2_crab', 'hw2_snake_asp', 'bat'],
        ['hw2_corsair_raider', 'hw2_corsair_scout', 'hw2_crab#1', 'mb_tick', 'tick_gold'],
        ['hw2_corsair_raider', 'hw2_corsair_captain', 'hw2_pirate_captain', 'mb_bat', 'spider#0'],
        ['hw2_corsair_captain', 'hw2_corsair_raider', 'hw2_corsair_scout', 'mb_maggot', 'tick_gold']
      ],
      floorMusic: Array.from({ length: levels }, () => 'hw2_pirate_cave'),
      levelBoss: levelBosses([{ floor: 2, boss: 'hw2_sinkage', start: [['hw2_pirate_raider', 6]], death: [['hw2_pirate_captain', 2]] }]),
      ...plates(levels, [['Pirate raid', 5], ['Bat swarm', 2], ['Tick nest', 2], ['Arrow storm', 3], ['Axe mill', 2]])
    },
    { theme: 'hw2_cave_light', bosses: ['hw2_dace_arden'], music: 'hw2_boss' }
  )
}

// --- The Rot --------------------------------------------------------------------

/** The rot from the crypt up to the throne: every rotten thing, Blight on the last floor, Judge Supreme past him. */
function theRot(): DungeonParameters {
  const levels = 7
  return dungeonRun(
    4,
    levels,
    {
      themes: ['hw2_crypt', 'hw2_crypt', 'hw2_obsidian', 'hw2_obsidian', 'hw2_throne_room', 'hw2_throne_room', 'hw2_throne_room'],
      levelMonsters: [
        ['hw2_rotten_crawler', 'hw2_rotten_footman', 'hw2_corrupt_vine', 'skeleton_lich', 'hw2_spider_rotten'],
        ['hw2_rotten_footman', 'hw2_rotten_defender', 'hw2_wasp_rotten', 'skeleton_lich#0', 'hw2_corrupt_vine'],
        ['hw2_rotten_sentry', 'hw2_wolf_rotten', 'hw2_boar_rotten', 'hw2_troll_brute_rotten', 'mb_doomspawner'],
        ['hw2_rotten_warlock', 'hw2_worg_rotten', 'hw2_shambler_rotten', 'hw2_troll_shaman_rotten', 'skeleton_lich'],
        ['hw2_rotten_templar', 'hw2_rotten_defender', 'hw2_troll_ruler_rotten', 'hw2_corrupt_vine', 'mb_wizard'],
        ['hw2_rotten_templar', 'hw2_rotten_warlock', 'hw2_shambler_rotten', 'hw2_worg_rotten', 'mb_eye'],
        ['hw2_rotten_sentry', 'hw2_rotten_templar', 'hw2_troll_ruler_rotten', 'hw2_corrupt_vine', 'skeleton_lich#0']
      ],
      floorMusic: ['hw2_corrupted_maze', 'hw2_corrupted_maze', 'hw2_superbia_corrupt', 'hw2_superbia_corrupt', 'hw2_superbia_corrupt', 'hw2_subtle_deception', 'hw2_subtle_deception'],
      levelBoss: levelBosses([{ floor: 6, boss: 'hw2_blight', start: [['hw2_rotten_footman', 6]], death: [['hw2_rotten_templar', 2]] }]),
      ...plates(levels, [['Rot bloom', 6], ['Lich council', 2], ['Necromancer', 2], ['Death orbs', 2], ['Purple drift', 2]])
    },
    { theme: 'hw2_throne_room', bosses: ['hw2_judge_supreme'], music: 'hw2_boss' }
  )
}

// --- Empire Siege ---------------------------------------------------------------

/** Up the thieves tower and into the throne room against the empire, AE's skeleton phalanx beside it. */
function empireSiege(): DungeonParameters {
  const levels = 6
  return dungeonRun(
    3,
    levels,
    {
      themes: ['hw2_thieves_tower', 'hw2_thieves_tower', 'hw2_thieves_tower', 'hw2_throne_room', 'hw2_throne_room', 'hw2_throne_room'],
      levelMonsters: [
        ['hw2_empire_pikeman', 'hw2_empire_crossbowman', 'hw2_empire_sage', 'skeleton_footman', 'skeleton_sentry'],
        ['hw2_empire_footman', 'hw2_empire_crossbowman', 'hw2_empire_sage', 'skeleton_defender', 'skeleton_archer#2'],
        ['hw2_empire_footman', 'hw2_empire_defender', 'hw2_empire_pikeman#1', 'skeleton_footman', 'bannerman'],
        ['hw2_empire_sentry', 'hw2_empire_warlock', 'hw2_empire_crossbowman#1', 'skeleton_defender', 'battlemage'],
        ['hw2_empire_defender#1', 'hw2_empire_footman#1', 'hw2_empire_sage#1', 'mb_templar', 'bannerman_bloodlust'],
        ['hw2_empire_templar', 'hw2_empire_warlock#1', 'hw2_empire_sentry#1', 'mb_shaftlocke_wizard', 'skeleton_sentry']
      ],
      floorMusic: ['hw2_castle_city_night', 'hw2_castle_city_night', 'hw2_castle_city_night', 'hw2_superbia_dungeon', 'hw2_superbia_dungeon', 'hw2_superbia_dungeon'],
      levelBoss: levelBosses([{ floor: 2, boss: 'hw2_barrington', start: [['hw2_empire_pikeman', 6]], death: [['hw2_empire_footman', 2]] }]),
      ...plates(levels, [['Empire patrol', 6], ['Skeleton squad', 3], ['Archer volley', 3], ['Spike gauntlet', 2], ['Axe mill', 2]])
    },
    { theme: 'hw2_throne_room', bosses: ['hw2_judge_supreme'], music: 'hw2_boss' }
  )
}

// --- the open world -------------------------------------------------------------

/** A square island of `size` tiles, the open-world family's limits, then the overrides. */
function isle(size: number, overrides: Partial<WorldDef>): WorldDef {
  return island({
    minWidth: size,
    maxWidth: size,
    minHeight: size,
    maxHeight: size,
    hub: 'camp',
    safeRadius: 20,
    trails: false,
    landmarks: true,
    ...overrides
  })
}

/** An island site's one boss. */
function siteBoss(boss: string): Partial<WorldDef> {
  return { bossCount: 1, bossSelection: 'lineup', bossLineup: { [boss]: 1 } }
}

/**
 * Islands, then the boss-prep lobby and the arena. A campaign with no floors
 * keeps one placeholder theme and pool, as parameters.txt reads it back.
 */
function islands(tier: Hw2Tier, worlds: WorldDef[], arena: ArenaDef, overrides: Partial<DungeonParameters> = {}): DungeonParameters {
  const params = campaign(0, {
    themes: ['hw2_prison'],
    levelMonsters: [[...worlds[0].monsters]],
    levelOrder: [L(0), ...worlds.map((_, i) => W(i)), L(1), B(0)],
    lobbies: tierLobbies(tier),
    playerTweaks: tierPlayerTweaks(tier),
    boss: { enabled: true, fights: [arenaFight(tier, arena)] },
    ...overrides
  })
  return withGatewayLocks({ ...params, world: { enabled: true, worlds } })
}

/** An island's bosses, every one at once: each takes its own site, spread round the island. */
function bounty(lineup: Readonly<Record<string, number>>): Partial<WorldDef> {
  const total = Object.values(lineup).reduce((a, b) => a + b, 0)
  return { buttons: 0, bossCount: total, bossSelection: 'lineup', bossLineup: { ...lineup } }
}

/**
 * Boss Hunt in the open, Pandemonium's way: three islands with no buttons,
 * only a pack of bosses each, AE's and HW2's together, to track down. Then
 * Doombringer, as Boss Hunt ends. No island has a timer, so Malgar may come.
 */
function bountyIsles(): DungeonParameters {
  return islands(
    4,
    [
      isle(192, {
        biome: 'hw2_coast',
        ...bounty({ hw2_sinkage: 1, boss_knight: 2, boss_lich: 1 }),
        monsters: ['hw2_corsair_raider', 'hw2_corsair_captain', 'hw2_rotten_footman', 'hw2_boar_rotten', 'mb_maggot'],
        music: 'hw2_paradise'
      }),
      isle(208, {
        biome: 'hw2_highlands',
        ...bounty({ hw2_dace_arden: 1, hw2_malgar: 1, boss_golem: 1, boss_warden: 1 }),
        monsters: ['hw2_thief_chieftain', 'hw2_troll_ruler', 'hw2_troll_brute_rotten', 'hw2_worg_rotten', 'mb_ice_troll'],
        music: 'hw2_highlands_day'
      }),
      isle(224, {
        biome: 'hw2_night_woods',
        ...bounty({ hw2_shock_widow: 1, hw2_blight: 1, boss_vampire: 1, boss_seeress: 1 }),
        monsters: ['hw2_spider_rotten', 'hw2_worg_rotten', 'hw2_shambler_rotten', 'hw2_rotten_templar', 'mb_bat'],
        music: 'hw2_outside_night'
      })
    ],
    { theme: 'hw2_obsidian', bosses: ['hw2_doombringer'], music: 'hw2_boss' },
    { lobbies: richLobbies(4) }
  )
}

/** Pirates and crabs on two palm islands; Sinkage holds the second, Barrington the arena. */
function coastalRaid(): DungeonParameters {
  return islands(
    1,
    [
      isle(144, {
        biome: 'hw2_coast',
        buttons: 3,
        bossCount: 0,
        monsters: ['hw2_crab', 'hw2_pirate_raider', 'hw2_pirate_scout', 'hw2_beetle_green', 'hw2_snake_asp'],
        music: 'hw2_paradise'
      }),
      isle(160, {
        biome: 'hw2_coast',
        buttons: 2,
        ...siteBoss('hw2_sinkage'),
        monsters: ['hw2_pirate_raider', 'hw2_pirate_captain', 'hw2_crab', 'hw2_wasp#0', 'skeleton_soldier'],
        music: 'hw2_pirate_cave'
      })
    ],
    { theme: 'hw2_sewer', bosses: ['hw2_barrington'], music: 'hw2_boss' }
  )
}

/** Three highland islands: wolves and beetles, then boars and trolls round Barrington, then Dace Arden. */
function highlandsExpedition(): DungeonParameters {
  return islands(
    2,
    [
      isle(160, {
        biome: 'hw2_highlands',
        buttons: 3,
        bossCount: 0,
        monsters: ['hw2_wolf_grey', 'hw2_wolf_black', 'hw2_beetle_green', 'hw2_beetle_black_ranged', 'hw2_wasp'],
        music: 'hw2_highlands_day'
      }),
      isle(176, {
        biome: 'hw2_highlands',
        buttons: 2,
        ...siteBoss('hw2_barrington'),
        monsters: ['hw2_boar', 'hw2_troll_brute', 'hw2_wolf_black', 'hw2_thief_bandit', 'mb_tick'],
        music: 'hw2_highlands_day'
      }),
      isle(176, {
        biome: 'hw2_highlands',
        buttons: 2,
        ...siteBoss('hw2_dace_arden'),
        monsters: ['hw2_thief_hunter', 'hw2_thief_mage', 'hw2_worg', 'hw2_troll_shaman', 'mb_eye'],
        music: 'hw2_highlands_night'
      })
    ],
    { theme: 'hw2_cave_dark', bosses: ['hw2_shock_widow'], music: 'hw2_boss' }
  )
}

/** The night woods: spiders round Shock Widow, worgs and the horde round Malgar, Blight in the crypt after. */
function nightWoods(): DungeonParameters {
  return islands(
    3,
    [
      isle(176, {
        biome: 'hw2_night_woods',
        buttons: 3,
        ...siteBoss('hw2_shock_widow'),
        monsters: ['hw2_spider_black', 'hw2_spider_white', 'hw2_spider_hatchling', 'hw2_wisp_lightning', 'mb_bat'],
        music: 'hw2_spider_cave'
      }),
      isle(192, {
        biome: 'hw2_night_woods',
        buttons: 3,
        ...siteBoss('hw2_malgar'),
        monsters: ['hw2_worg', 'hw2_wolf_demon', 'hw2_horde_warrior', 'hw2_horde_necromancer', 'hw2_horde_guard'],
        music: 'hw2_outside_night'
      })
    ],
    { theme: 'hw2_crypt', bosses: ['hw2_blight'], music: 'hw2_boss' }
  )
}

export interface ClaudePresetDef {
  id: string
  label: string
  tier: Hw2Tier
  description: string
  world: boolean
  build: () => DungeonParameters
}

/** Alphabetical within each subsection, as the stock Claude Generated groups. */
export const HW2_CLAUDE_PRESETS: readonly ClaudePresetDef[] = [
  {
    id: 'hw2-claude-boss-hunt',
    label: 'Boss Hunt',
    tier: 4,
    world: false,
    description:
      'Ten floors, each held by a boss: the Knight, the Lich, Krilith and the Wraith first (an Endgame party cuts them down fast), then Sinkage, Shock Widow, Dace Arden, Malgar and Judge Supreme, then Blight on the last floor. Doombringer waits in the arena.',
    build: bossHunt
  },
  {
    id: 'hw2-claude-empire-siege',
    label: 'Empire Siege',
    tier: 3,
    world: false,
    description:
      'Up the thieves tower and into the throne room against the empire’s pikes, crossbows, sages, footmen and templars, with AE’s skeleton phalanx beside them. Barrington holds floor 3, and Judge Supreme the arena.',
    build: empireSiege
  },
  {
    id: 'hw2-claude-pandemonium',
    label: 'Pandemonium',
    tier: 4,
    world: false,
    description:
      'Six floors, each held by a pack of bosses at once, AE’s and HW2’s together: Sinkage and two Liches, Dace Arden and three Knights, Shock Widow with the Seeress and the Eye, Barrington and Malgar with the Warden and the Golem, Blight with the Vampire and the Wraith, then Judge Supreme with Anubis and Krilith. Six more in the arena, Judge Supreme at their head. Half as much gold again in both lobbies.',
    build: pandemonium
  },
  {
    id: 'hw2-claude-pirate-cove',
    label: 'Pirate Cove',
    tier: 2,
    world: false,
    description:
      'Commodore Sinkage’s crew through the sewers and the sea caves: pirates, then corsairs, with crabs and AE bats and ticks. Sinkage holds floor 3, and Dace Arden waits in the arena.',
    build: pirateCove
  },
  {
    id: 'hw2-claude-the-rot',
    label: 'The Rot',
    tier: 4,
    world: false,
    description:
      'The rot from the crypt up to the throne room: every rotten thing HW2 has, corrupt vines and AE liches. Blight holds the last floor, and Judge Supreme the arena.',
    build: theRot
  },
  {
    id: 'hw2-world-bounty-isles',
    label: 'Bounty Isles',
    tier: 4,
    world: true,
    description:
      'Boss Hunt in the open: three islands with no buttons, only bosses to track down, four each, AE’s and HW2’s together. Sinkage, two Knights and the Lich on the coast; Dace Arden, Malgar, the Golem and the Warden in the highlands; Shock Widow, Blight, the Vampire and the Seeress in the night woods. Doombringer waits in the arena. Half as much gold again in both lobbies.',
    build: bountyIsles
  },
  {
    id: 'hw2-world-coastal-raid',
    label: 'Coastal Raid',
    tier: 1,
    world: true,
    description:
      'Two palm islands: pirates, crabs and beetles on the first, three buttons to find; Sinkage’s camp on the second. Then Barrington in the arena.',
    build: coastalRaid
  },
  {
    id: 'hw2-world-highlands-expedition',
    label: 'Highlands Expedition',
    tier: 2,
    world: true,
    description:
      'Three highland islands: wolves and beetles, then boars and trolls round Barrington, then thieves and worgs round Dace Arden by night. Shock Widow waits in the wolf caves.',
    build: highlandsExpedition
  },
  {
    id: 'hw2-world-night-woods',
    label: 'Night Woods',
    tier: 3,
    world: true,
    description:
      'Two islands of the night woods: spiders round Shock Widow, then worgs and the horde round Malgar. Blight waits in the crypt after.',
    build: nightWoods
  }
]
