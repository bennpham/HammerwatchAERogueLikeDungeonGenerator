/**
 * What the Hammerwatch 2 campaign presets share (docs/plans/hammerwatch-2-presets.md):
 * the four tiers, each starting on one of the HW2 player presets, their gold,
 * arena waves and mystery buttons, and the HW2 dungeon's themes and music.
 *
 * Balance (the user's rule, 2026-11-28): a level-1 HW2 character is about a
 * maxed AE character, and a level-50 one vaporizes AE monsters, even the strong
 * ones. So every tier mixes AE monsters in for variety, and the higher tiers use
 * AE mini-bosses, then AE bosses, as fodder. HW2 monsters are sorted into bands
 * by HW2's own health (`actors/_actor_stats.inc`):
 *
 *   B1  ≤130 HP     ticks, bats, crabs, small beetles, grubs, pirates, grey wolves
 *   B2  180–600     black wolves, thieves, horde, the empire's pikes and crossbows
 *   B3  650–1800    worgs, trolls, archons, the empire's footmen, shamblers, wisps
 *   B4  1400–3000   the rotten, templars, archon advocates
 *
 * Pure data: every helper returns fresh objects and draws no random values.
 */

import { bossDeathBuffs, scatterWave, stockWavePickups, SHOOTER_ARROW_TRAPS } from '../../../config/parameters'
import type { BossWave, LobbyOptions, WaveEntry } from '../../../config/parameters'
import { lobby } from '../../../config/presetHelpers'
import { mysteryButton, mysteryKit } from '../../../config/presetMystery'
import type { MysteryPicks } from '../../../config/presetMystery'
import { playerPresetById, prunePlayerTweaks } from '../../../players'
import type { PlayerTweaks } from '../../../players'

export type Hw2Tier = 1 | 2 | 3 | 4

/** The HW2 player preset each tier starts on. */
export const TIER_PLAYER_PRESET: Readonly<Record<Hw2Tier, string>> = {
  1: 'hw2-level-1',
  2: 'hw2-level-10',
  3: 'hw2-level-25',
  4: 'hw2-level-50'
}

/** A tier's player tweaks, as loading its player preset gives them. */
export function tierPlayerTweaks(tier: Hw2Tier): PlayerTweaks {
  return prunePlayerTweaks(playerPresetById(TIER_PLAYER_PRESET[tier])!.build())
}

/**
 * Each tier's two lobbies' gold. The HW2 shop sells to tier 99 and its prices
 * keep climbing (players/hw2Shop.ts): one class's health, mana, armor and main
 * attack cost about 75 000 to tier 6, 200 000 to tier 10 and 800 000 to tier 20.
 */
export const TIER_GOLD: Readonly<Record<Hw2Tier, readonly [number, number]>> = {
  1: [75000, 130000],
  2: [130000, 200000],
  3: [200000, 300000],
  4: [300000, 500000]
}

/** The HW2 dungeon, deepest last: one theme a floor of the classic shape. */
export const HW2_DUNGEON = [
  'hw2_prison',
  'hw2_sewer',
  'hw2_crypt',
  'hw2_cave_dark',
  'hw2_cave_light',
  'hw2_thieves_tower',
  'hw2_obsidian',
  'hw2_throne_room'
] as const

/** Each HW2 theme's own music. */
export const HW2_THEME_MUSIC: Readonly<Record<string, string>> = {
  hw2_prison: 'hw2_prison',
  hw2_sewer: 'hw2_sewers',
  hw2_crypt: 'hw2_crypt',
  hw2_cave_dark: 'hw2_caves_dark',
  hw2_cave_light: 'hw2_caves_light',
  hw2_thieves_tower: 'hw2_thieves_tower',
  hw2_obsidian: 'hw2_obsidian_spire',
  hw2_throne_room: 'hw2_superbia_dungeon'
}

/** The music for each of `themes`. */
export function musicFor(themes: readonly string[]): string[] {
  return themes.map((t) => HW2_THEME_MUSIC[t])
}

/** A preset's two lobbies, both the house: a town tune, then the boss-prep one. */
export function tierLobbies(tier: Hw2Tier): LobbyOptions[] {
  const [first, second] = TIER_GOLD[tier]
  return [
    lobby('BETA-dungeon-prep', { startingGold: first, music: 'hw2_town_day' }),
    lobby('BETA-boss-prep', { startingGold: second, music: 'hw2_at_the_gates' })
  ]
}

/**
 * Each tier's two rooms of Hammerwatch 2's own (custom/hw2/lobbies.ts), after
 * what the tier fights: its start, then the room before its fight.
 *
 * 1. pirates, Commodore Sinkage: Hammer Island's village, then its pirates' hideout;
 * 2. thieves, Dace Arden: Aventurine, then the thieves' basement;
 * 3. Shock Widow, Dace Arden, Malgar: Sild in ruins, then Dace Arden's own altar;
 * 4. the rot, Judge Supreme, Blight, Doombringer: Mistdeep, then the Restored Throne Room.
 */
export const TIER_ROOMS: Readonly<Record<Hw2Tier, readonly [string, string]>> = {
  1: ['hw2_hammer_village', 'hw2_hammer_hideout'],
  2: ['hw2_aventurine', 'hw2_thieves_basement'],
  3: ['hw2_sild', 'hw2_black_tear_altar'],
  4: ['hw2_mistdeep', 'hw2_throne_room']
}

/** `tierLobbies` in Hammerwatch 2's own rooms (`TIER_ROOMS`). */
export function hw2TierLobbies(tier: Hw2Tier): LobbyOptions[] {
  const [first, second] = TIER_GOLD[tier]
  const [start, bossPrep] = TIER_ROOMS[tier]
  return [
    lobby(start, { startingGold: first, music: 'hw2_town_day' }),
    lobby(bossPrep, { startingGold: second, music: 'hw2_at_the_gates' })
  ]
}

/**
 * An escape floor's pool: `monsters` plus enough breakable battlements to make
 * a bit over 40% of it, the share the stock escape floors keep (tests/presets.test.ts).
 */
export function escapePool(monsters: readonly string[]): string[] {
  const battlements = Math.floor((2 * monsters.length) / 3) + 1
  return [...Array.from({ length: battlements }, () => 'tower_battlement_empty'), ...monsters]
}

/** HW2 squads for the mystery plates, beside the stock pool's. */
export function hw2MysteryKit(): ReturnType<typeof mysteryKit> {
  return mysteryKit([
    mysteryButton('Pirate raid', 'Pirates!', {
      monsters: [['hw2_pirate_raider', 6], ['hw2_pirate_scout', 4], ['hw2_pirate_captain', 1]]
    }),
    mysteryButton('Beetle swarm', 'Beetles!', {
      monsters: [['hw2_beetle_green', 10], ['hw2_beetle_black', 4]]
    }),
    mysteryButton('Wolf pack', 'The pack hunts', {
      monsters: [['hw2_wolf_grey', 6], ['hw2_wolf_black', 2]]
    }),
    mysteryButton("Thieves' den", 'Thieves!', {
      monsters: [['hw2_thief_bandit', 4], ['hw2_thief_hunter', 2], ['hw2_thief_mage', 2]]
    }),
    mysteryButton('Horde rising', 'The horde rises', {
      monsters: [['hw2_horde_crawler', 8], ['hw2_horde_warrior', 3], ['hw2_horde_necromancer', 1]]
    }),
    mysteryButton('Empire patrol', 'Halt!', {
      monsters: [['hw2_empire_pikeman', 4], ['hw2_empire_crossbowman', 3], ['hw2_empire_footman', 1]]
    }),
    mysteryButton('Troll hunt', 'Trolls!', {
      monsters: [['hw2_troll_brute', 2], ['hw2_troll_shaman', 1]]
    }),
    mysteryButton('Archon court', 'The archons judge you', {
      monsters: [['hw2_archon_occultist', 2], ['hw2_archon_sniper', 2]]
    }),
    mysteryButton('Rot bloom', 'The rot spreads', {
      monsters: [['hw2_rotten_crawler', 8], ['hw2_rotten_footman', 2], ['hw2_rotten_warlock', 1]]
    })
  ])
}

/** Each tier's plate squads: HW2's by band, a few stock ones, and stock traps. */
export const TIER_THREATS: Readonly<Record<Hw2Tier, MysteryPicks>> = {
  1: [['Pirate raid', 3], ['Beetle swarm', 3], ['Wolf pack', 2], ['Skeleton squad', 2], ['Arrow storm', 3], ['Fireball ring', 2]],
  2: [["Thieves' den", 3], ['Horde rising', 3], ['Empire patrol', 2], ['Necromancer', 2], ['Axe mill', 2], ['Spike gauntlet', 2]],
  3: [['Troll hunt', 3], ['Archon court', 3], ['Empire patrol', 2], ['Lich council', 2], ['Death orbs', 2], ['Purple drift', 2]],
  4: [['Rot bloom', 4], ['Archon court', 2], ['Troll hunt', 2], ['Lich council', 2], ['Death orbs', 2], ["Dragon's breath", 1]]
}

/** Each tier's plate squad for the escape floor. */
export const TIER_ESCAPE_SQUAD: Readonly<Record<Hw2Tier, string>> = {
  1: 'Wolf pack',
  2: "Thieves' den",
  3: 'Troll hunt',
  4: 'Rot bloom'
}

/** Five wave tiers (start, 75%, 50%, 25%, the boss's death), every entry anchored. */
function waveTable(tiers: readonly [WaveEntry[], WaveEntry[], WaveEntry[], WaveEntry[], WaveEntry[]]): BossWave[] {
  const drops = stockWavePickups()
  return [
    scatterWave([], tiers[0], 3000),
    scatterWave([], tiers[1], 2500),
    scatterWave([], tiers[2], 2000, [], drops.half),
    scatterWave([], tiers[3], 1500, [], drops.quarter, SHOOTER_ARROW_TRAPS),
    scatterWave([], tiers[4], 1500, bossDeathBuffs(), drops.death, SHOOTER_ARROW_TRAPS)
  ]
}

/** A tier's arena waves: its band of HW2 monsters, an AE one or two in each. */
export function tierArenaWaves(tier: Hw2Tier): BossWave[] {
  switch (tier) {
    case 1:
      return waveTable([
        [['hw2_pirate_raider', 16], ['hw2_wolf_grey', 10], ['skeleton_soldier', 8]],
        [['hw2_pirate_scout', 12], ['hw2_beetle_green', 16], ['skeleton_archer', 8]],
        [['hw2_horde_crawler', 20], ['hw2_pirate_captain', 6], ['skeleton_lich', 2]],
        [['hw2_wolf_black', 6], ['hw2_thief_bandit', 6], ['mb_eye', 1]],
        [['hw2_horde_warrior', 6], ['hw2_wasp', 8], ['wisp', 10]]
      ])
    case 2:
      return waveTable([
        [['hw2_thief_bandit', 10], ['hw2_thief_brute', 6], ['hw2_wolf_black', 8]],
        [['hw2_empire_pikeman', 8], ['hw2_empire_crossbowman', 8], ['mb_skeleton_guard#0', 2]],
        [['hw2_horde_soldier', 8], ['hw2_horde_necromancer', 3], ['hw2_corsair_raider', 6]],
        [['hw2_wolf_demon', 6], ['hw2_worg', 2], ['mb_wizard', 1]],
        [['hw2_troll_brute', 2], ['hw2_archon_sniper', 3], ['hw2_wisp_fire', 4]]
      ])
    case 3:
      return waveTable([
        [['hw2_empire_footman', 6], ['hw2_troll_brute', 3], ['hw2_horde_guard', 2]],
        [['hw2_archon_punisher', 4], ['hw2_archon_sniper', 4], ['mb_eye', 2]],
        [['hw2_shambler_small', 4], ['hw2_wisp_lightning', 4], ['hw2_troll_shaman', 2]],
        [['hw2_corsair_captain', 3], ['hw2_empire_warlock', 4], ['mb_doomspawner', 2]],
        [['hw2_rotten_footman', 4], ['hw2_rotten_warlock', 2], ['hw2_troll_ruler', 1]]
      ])
    case 4:
      return waveTable([
        [['hw2_rotten_footman', 6], ['hw2_rotten_defender', 4], ['hw2_rotten_sentry', 4]],
        [['hw2_troll_brute_rotten', 3], ['hw2_shambler_rotten', 2], ['mb_wizard', 2]],
        [['hw2_archon_advocate', 1], ['hw2_empire_templar', 2], ['hw2_worg_rotten', 2]],
        [['hw2_rotten_templar', 2], ['hw2_troll_ruler_rotten', 1], ['mb_doomspawner', 2]],
        [['hw2_rotten_warlock', 3], ['hw2_troll_shaman_rotten', 2], ['hw2_archon_wizard', 3]]
      ])
  }
}
