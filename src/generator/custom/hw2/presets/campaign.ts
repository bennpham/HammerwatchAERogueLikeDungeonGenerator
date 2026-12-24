/**
 * Hammerwatch 2 Campaign Mode: the Hammerwatch 2 Campaign, and throwbacks to
 * the stock Castle, Shaftlocke and Desert campaigns. All start a level-1 HW2
 * party in town, and every town sells one more tier, as stock Campaign Mode
 * does (config/campaignModePresets.ts, whose `acts()` builds these too).
 *
 * Longer than stock: four floors an act. Gold is the HW2 shop's scale (its
 * prices climb to tier 99, players/hw2Shop.ts): by the last town a party can
 * have bought one class's health, mana, armor and main attack to about tier 25.
 */

import { acts, castleDef, desertDef, shaftlockeDef } from '../../../config/campaignModePresets'
import type { Act, CampaignModeDef } from '../../../config/campaignModePresets'
import type { DungeonParameters } from '../../../config/parameters'
import type { MysteryPicks } from '../../../config/presetMystery'
import { hw2MysteryKit, tierArenaWaves, tierPlayerTweaks } from './common'
import type { Hw2Tier } from './common'

/** The towns' gold, first town to last. */
export const HW2_TOWN_GOLD: readonly number[] = [75000, 130000, 150000, 200000, 260000, 480000]

/**
 * The Hammerwatch 2 Campaign's rooms (custom/hw2/lobbies.ts): Hammer Island's
 * village to start, then before each act's fight a room from its own country:
 * the pirates' hideout (Sinkage), Wayne's grotto (Barrington, in the caves), the
 * thieves' basement (their tower), Sild under the Obsidian Spire, and Castle
 * Superbia's restored throne room.
 */
export const HW2_CAMPAIGN_ROOMS: readonly string[] = [
  'hw2_hammer_village',
  'hw2_hammer_hideout',
  'hw2_waynes_hideout',
  'hw2_thieves_basement',
  'hw2_sild',
  'hw2_throne_room'
]

/** What every HW2 campaign shares: the level-1 party, the gold, HW2's plates and arena waves by tier. */
function hw2Campaign(def: CampaignModeDef, tiers: readonly Hw2Tier[]): DungeonParameters {
  return acts({
    ...def,
    townGold: HW2_TOWN_GOLD.slice(0, def.acts.length + 1),
    playerTweaks: tierPlayerTweaks(1),
    kit: hw2MysteryKit,
    actWaves: (a) => tierArenaWaves(tiers[a])
  })
}

/** Five acts of four floors down HW2's dungeon, Sinkage to Blight or Doombringer. */
function hammerwatch2(): DungeonParameters {
  const act = (a: Omit<Act, 'arenaMusic'>): Act => ({ ...a, arenaMusic: 'hw2_boss' })
  return hw2Campaign(
    {
      town: HW2_CAMPAIGN_ROOMS[0],
      bossPrepTowns: HW2_CAMPAIGN_ROOMS.slice(1),
      townMusic: 'hw2_town_day',
      bossPrepMusic: 'hw2_at_the_gates',
      waves: () => tierArenaWaves(1),
      skillTiers: [1, 2, 3, 4, 5, 5],
      itemTiers: [[1], [1, 2], [2, 3], [3, 4], [4, 5], [5]],
      acts: [
        act({
          themes: ['hw2_prison', 'hw2_prison', 'hw2_sewer', 'hw2_sewer'],
          monsters: [
            ['hw2_tick', 'hw2_bat', 'hw2_maggot_grub', 'hw2_rotten_crawler', 'skeleton_warrior'],
            ['hw2_tick', 'hw2_crab', 'hw2_beetle_green', 'hw2_maggot_grub', 'skeleton_archer'],
            ['hw2_crab', 'hw2_pirate_raider', 'hw2_pirate_scout', 'hw2_maggot_giant', 'slime'],
            ['hw2_pirate_raider', 'hw2_pirate_scout', 'hw2_pirate_captain', 'hw2_beetle_black', 'skeleton_soldier']
          ],
          music: 'hw2_prison',
          bossPool: ['hw2_sinkage'],
          arenaTheme: 'hw2_sewer',
          threats: [['Pirate raid', 3], ['Beetle swarm', 3], ['Bat swarm', 2], ['Arrow storm', 3]]
        }),
        act({
          themes: ['hw2_crypt', 'hw2_crypt', 'hw2_cave_dark', 'hw2_cave_dark'],
          monsters: [
            ['hw2_horde_crawler', 'hw2_spider_hatchling', 'hw2_horde_warrior', 'skeleton_lich#3', 'wisp'],
            ['hw2_horde_warrior', 'hw2_horde_ranger', 'hw2_horde_necromancer', 'hw2_spider_black#0', 'eye'],
            ['hw2_wolf_grey', 'hw2_wolf_black', 'hw2_thief_bandit', 'hw2_beetle_black_ranged', 'mb_tick'],
            ['hw2_wolf_black', 'hw2_thief_hunter', 'hw2_thief_mage', 'hw2_thief_brute', 'mb_eye']
          ],
          music: 'hw2_crypt',
          bossPool: ['hw2_barrington'],
          arenaTheme: 'hw2_cave_dark',
          threats: [['Horde rising', 3], ['Wolf pack', 3], ["Thieves' den", 2], ['Necromancer', 2], ['Axe mill', 2]]
        }),
        act({
          themes: ['hw2_cave_light', 'hw2_cave_light', 'hw2_thieves_tower', 'hw2_thieves_tower'],
          monsters: [
            ['hw2_spider_white', 'hw2_spider_black', 'hw2_wisp_ice', 'hw2_beetle_frost', 'mb_maggot'],
            ['hw2_empire_pikeman', 'hw2_empire_crossbowman', 'hw2_empire_sage', 'hw2_spider_white', 'mb_skeleton_guard#0'],
            ['hw2_thief_chieftain', 'hw2_empire_crossbowman', 'hw2_empire_sage', 'hw2_wolf_demon', 'mb_wizard'],
            ['hw2_empire_footman', 'hw2_empire_defender', 'hw2_thief_chieftain', 'hw2_corsair_raider', 'mb_doomspawner']
          ],
          music: 'hw2_thieves_tower',
          bossPool: ['hw2_dace_arden', 'hw2_shock_widow'],
          arenaTheme: 'hw2_thieves_tower',
          threats: [['Empire patrol', 3], ["Thieves' den", 2], ['Wolf pack', 2], ['Spike gauntlet', 2], ['Purple drift', 2]]
        }),
        act({
          themes: ['hw2_obsidian', 'hw2_obsidian', 'hw2_obsidian', 'hw2_obsidian'],
          monsters: [
            ['hw2_archon_occultist', 'hw2_archon_sniper', 'hw2_troll_brute', 'hw2_worg', 'mb_eye'],
            ['hw2_archon_punisher', 'hw2_archon_wizard', 'hw2_troll_shaman', 'hw2_wisp_fire', 'mb_sharpshooter'],
            ['hw2_troll_ruler', 'hw2_shambler_small', 'hw2_eye_of_confusion', 'hw2_archon_sniper', 'mb_templar'],
            ['hw2_archon_advocate', 'hw2_shambler_big', 'hw2_troll_ruler', 'hw2_horde_guard', 'mb_shaftlocke_wizard']
          ],
          music: 'hw2_obsidian_spire',
          bossPool: ['hw2_malgar', 'hw2_judge_supreme'],
          arenaTheme: 'hw2_obsidian',
          threats: [['Archon court', 3], ['Troll hunt', 3], ['Lich council', 2], ['Death orbs', 2], ['Confusion', 1]]
        }),
        act({
          themes: ['hw2_throne_room', 'hw2_throne_room', 'hw2_throne_room', 'hw2_throne_room'],
          monsters: [
            ['hw2_rotten_footman', 'hw2_rotten_defender', 'hw2_rotten_crawler', 'hw2_wolf_rotten', 'mb_wizard'],
            ['hw2_rotten_sentry', 'hw2_rotten_warlock', 'hw2_spider_rotten', 'hw2_boar_rotten', 'mb_doomspawner'],
            ['hw2_rotten_templar', 'hw2_empire_templar', 'hw2_troll_brute_rotten', 'hw2_worg_rotten', 'mb_eye'],
            ['hw2_rotten_templar', 'hw2_shambler_rotten', 'hw2_troll_ruler_rotten', 'hw2_archon_advocate', 'mb_templar']
          ],
          music: 'hw2_superbia_corrupt',
          bossPool: ['hw2_blight', 'hw2_doombringer'],
          arenaTheme: 'hw2_throne_room',
          threats: [['Rot bloom', 4], ['Archon court', 2], ['Lich council', 2], ['Death orbs', 2], ["Dragon's breath", 1]]
        })
      ]
    },
    [1, 1, 2, 3, 4]
  )
}

/** One act's HW2 additions in a throwback. */
interface ThrowbackAct {
  /** added to each of the stock act's floors */
  adds: string[]
  /** the act's new fourth floor, on its last theme */
  fourth: string[]
  /** an HW2 boss the act's arena may roll too */
  boss?: string
  /** an HW2 squad among the act's plates */
  threat: string
}

/**
 * A stock campaign, an act at a time, with a fourth floor an act, HW2 monsters
 * by depth on top of the stock ones, and HW2 bosses from act 2 on. The floors
 * keep their stock music, the throwback; the towns and every boss fight play
 * HW2's, as the Hammerwatch 2 Campaign does (asked 2026-11-28).
 */
function throwback(stock: CampaignModeDef, extra: readonly ThrowbackAct[], tiers: readonly Hw2Tier[]): DungeonParameters {
  if (extra.length !== stock.acts.length) throw new Error(`${extra.length} HW2 acts for ${stock.acts.length}`)
  const acted: Act[] = stock.acts.map((act, a) => {
    const x = extra[a]
    const threats: MysteryPicks = [...act.threats, [x.threat, 3]]
    return {
      ...act,
      themes: [...act.themes, act.themes[act.themes.length - 1]],
      monsters: [...act.monsters.map((pool) => [...pool, ...x.adds]), [...x.fourth]],
      bossPool: x.boss === undefined ? [...act.bossPool] : [...act.bossPool, x.boss],
      threats,
      arenaMusic: 'hw2_boss'
    }
  })
  const opening = stock.opening && { ...stock.opening, monsters: [...stock.opening.monsters, 'hw2_beetle_green', 'hw2_snake_asp'] }
  return hw2Campaign(
    {
      ...stock,
      acts: acted,
      townMusic: 'hw2_town_day',
      bossPrepMusic: 'hw2_at_the_gates',
      ...(opening === undefined ? {} : { opening })
    },
    tiers
  )
}

function castleThrowback(): DungeonParameters {
  return throwback(
    castleDef(),
    [
      { adds: ['hw2_tick', 'hw2_maggot_grub'], fourth: ['hw2_pirate_raider', 'hw2_pirate_scout', 'hw2_rotten_crawler', 'skeleton_warrior', 'skeleton_archer'], threat: 'Pirate raid' },
      { adds: ['hw2_thief_bandit', 'hw2_horde_warrior'], fourth: ['hw2_thief_hunter', 'hw2_thief_mage', 'hw2_horde_ranger', 'skeleton_soldier', 'temple_archer'], boss: 'hw2_barrington', threat: "Thieves' den" },
      { adds: ['hw2_archon_sniper', 'hw2_wisp_ice'], fourth: ['hw2_archon_occultist', 'hw2_archon_wizard', 'hw2_eye_of_confusion', 'eye', 'wisp#3'], boss: 'hw2_dace_arden', threat: 'Archon court' },
      { adds: ['hw2_rotten_footman', 'hw2_empire_templar'], fourth: ['hw2_rotten_sentry', 'hw2_rotten_warlock', 'hw2_troll_ruler', 'mb_wizard', 'skeleton_lich'], boss: 'hw2_judge_supreme', threat: 'Rot bloom' }
    ],
    [1, 2, 3, 4]
  )
}

function shaftlockeThrowback(): DungeonParameters {
  return throwback(
    shaftlockeDef(),
    [
      { adds: ['hw2_horde_crawler', 'hw2_pirate_raider'], fourth: ['hw2_pirate_scout', 'hw2_pirate_captain', 'hw2_rotten_crawler', 'prison_warrior', 'prison_archer'], threat: 'Pirate raid' },
      { adds: ['hw2_horde_warrior', 'hw2_spider_black'], fourth: ['hw2_horde_soldier', 'hw2_horde_necromancer', 'hw2_beetle_black_ranged', 'tick_gold', 'spider#1'], boss: 'hw2_shock_widow', threat: 'Horde rising' },
      { adds: ['hw2_empire_footman', 'hw2_archon_punisher'], fourth: ['hw2_empire_sentry', 'hw2_empire_warlock', 'hw2_archon_sniper', 'eye', 'wisp'], boss: 'hw2_malgar', threat: 'Empire patrol' },
      { adds: ['hw2_rotten_defender', 'hw2_troll_shaman_rotten'], fourth: ['hw2_rotten_templar', 'hw2_rotten_warlock', 'hw2_worg_rotten', 'battlemage', 'skeleton_defender'], boss: 'hw2_judge_supreme', threat: 'Rot bloom' }
    ],
    [1, 2, 3, 4]
  )
}

function desertThrowback(): DungeonParameters {
  return throwback(
    desertDef(),
    [
      { adds: ['hw2_beetle_green', 'hw2_snake_asp'], fourth: ['hw2_wasp#0', 'hw2_beetle_black', 'hw2_spider_hatchling', 'scorpion', 'tick'], threat: 'Beetle swarm' },
      { adds: ['hw2_beetle_frost', 'hw2_wisp_ice'], fourth: ['hw2_beetle_frost_ranged', 'hw2_wolf_demon', 'hw2_troll_brute', 'troll_ice', 'elemental_ice'], boss: 'hw2_shock_widow', threat: 'Troll hunt' },
      { adds: ['hw2_rotten_sentry', 'hw2_archon_sniper'], fourth: ['hw2_rotten_footman', 'hw2_rotten_templar', 'hw2_archon_advocate', 'mummy_lich', 'mummy'], boss: 'hw2_blight', threat: 'Rot bloom' }
    ],
    [1, 3, 4]
  )
}

export interface CampaignPresetDef {
  id: string
  label: string
  description: string
  build: () => DungeonParameters
}

export const HW2_CAMPAIGN_MODE: readonly CampaignPresetDef[] = [
  {
    id: 'hw2-campaign',
    label: 'Hammerwatch 2 Campaign',
    description:
      'Hammerwatch 2’s dungeon in five acts of four floors, starting in Hammer Island’s village and stopping in a new Hammerwatch 2 room before each fight (the pirates’ hideout, Wayne’s grotto, the thieves’ basement, the ruins of Sild, the restored throne room), where the shops sell one more tier and the gold grows with the HW2 shop’s prices. Pirates and beetles, then the horde, wolves and thieves, the empire and spiders, archons and trolls, and the rot. Sinkage, Barrington, Dace Arden or Shock Widow, Malgar or Judge Supreme, then Blight or Doombringer. Starts on the HW2 level-1 player preset. About 5 hours.',
    build: hammerwatch2
  },
  {
    id: 'hw2-campaign-castle',
    label: 'Castle Campaign (HW2)',
    description:
      'Castle Campaign with a fourth floor an act and HW2 monsters on top of the stock ones, deeper by the act: pirates, then thieves and the horde, archons, the rot. Barrington, Dace Arden and Judge Supreme join the knight, the lich and the dragon. Starts on the HW2 level-1 player preset, with the HW2 shop’s gold.',
    build: castleThrowback
  },
  {
    id: 'hw2-campaign-shaftlocke',
    label: 'Shaftlocke Campaign (HW2)',
    description:
      'Shaftlocke Campaign with a fourth floor an act and HW2 monsters on top of the stock ones: pirates in the prison, the horde in the crypt, the empire and archons in the archives, the rot on the battlements. Shock Widow, Malgar and Judge Supreme join the Shaftlocke bosses. Starts on the HW2 level-1 player preset, with the HW2 shop’s gold.',
    build: shaftlockeThrowback
  },
  {
    id: 'hw2-campaign-desert',
    label: 'Desert Campaign (HW2)',
    description:
      'Desert Campaign with a fourth floor an act and HW2 monsters on top of the stock ones: beetles and snakes in the sand, frost beetles and trolls in the ice caves, the rot in the pyramid. Shock Widow joins Krilith, and Blight joins Anubis. Starts on the HW2 level-1 player preset, with the HW2 shop’s gold.',
    build: desertThrowback
  }
]
