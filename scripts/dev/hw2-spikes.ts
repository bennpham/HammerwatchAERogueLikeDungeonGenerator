// Dev tool: install the Hammerwatch 2 spike scenarios (docs/discovery/hammerwatch-2-spikes.md)
// into the local AE, through the app's own generate → copy → pack → install path.
//
//   node scripts/run-ts.mjs scripts/dev/hw2-spikes.ts [--presets] [--lobbies] [--tours] [--pickups] [--projectiles] [--remove]
//
//   dungeon_11260001  S1 + S3: HW2 themes, monsters and music on floors 1–3 (floor 2 on
//                     default music, to hear AE's return), an HW2 arena and lobby track.
//                     Textures plain, from the unpacked extract.
//   dungeon_11260002  S1 + S3 on a World: an HW2 Highlands island with HW2 monsters and music.
//   dungeon_11260004  S2: floor 1 has three of HW2's grey wolves; the copy carries the HW2
//                     scripts they need (DashStrike.as, and easeSineOut in Hw2Compat.as).
//   dungeon_11260005  S5: every HW2 boss's scripts, to see them all compile, and a first look
//                     at Commodore Sinkage on floor 1 (not S6: no arena).
//   dungeon_11260006  S6: Commodore Sinkage as the first arena's boss, right after the first
//                     lobby: the generated arena, our boss bar.
//   dungeon_11260007  S7, one boss each, its arena right after the first lobby: Blight.
//   dungeon_11260008  … Doombringer.
//   dungeon_11260009  … Barrington.
//   dungeon_11260010  … Archibald. (The other five HW2 bosses are confirmed.)
//   dungeon_11260011  Doombringer on a World island right after the first lobby, perched on
//                     the island's west or east end.
//   dungeon_11260012  Blight away from an arena: a World island right after the first lobby
//                     holds him at a site, and floor 1's boss is Blight, waiting in a room.
//   dungeon_11260013  The wider HW2 roster, with HW2's own sound effects: floor 1 beasts,
//                     floor 2 humans, floor 3 undead, on HW2 themes.
//   dungeon_11260014  Doombringer's arena again (#157), to get a verdict: no cover pillars, and a
//                     pile of upgrades and potions dropped as the party arrives.
//   dungeon_11260015  HW2 bosses as floor bosses: floor 1 Sinkage, 2 Shock Widow, 3 Dace Arden,
//                     4 Barrington (Malgar and Judge, confirmed in arenas, left out on request).
//   dungeon_11260016  The same four on one World island, right after the first lobby.
//   dungeon_11260017  The HW2 level-1 player preset as a player gets it (not upgraded), every
//                     price 0: skills 2 and 3 owned, the shop past tier 5. A stock campaign.
//   dungeon_11260018  The Hammerwatch 2 campaign presets (--presets installs only these six), each
//                     as the preset builds it: Classic Tier 1, …
//   dungeon_11260019  … Classic Tier 4 (Endgame),
//   dungeon_11260020  … Bonus Gauntlet (HW2 twist),
//   dungeon_11260021  … the Hammerwatch 2 Campaign,
//   dungeon_11260022  … Boss Hunt,
//   dungeon_11260023  … Coastal Raid (open world).
//   dungeon_11290001  The Hammerwatch 2 lobbies (--lobbies installs only these two): the Restored
//                     Throne Room before floor 1 and again before the fight (blue, then red
//                     teleporter), 10 000 gold and one of each upgrade on the floor.
//   dungeon_11290002  … Hammer Island's village, the same way.
//   dungeon_11290003  … a tour of the five indoor rooms, one after another, then one floor
//                     (--tours installs only these two).
//   dungeon_11290004  … a tour of the six outdoor rooms, the same way.
//                     All four keep their source in <AE>/editor/generated/<id>/, to open the lobby
//                     levels (01_lobby1.lvl, …) in the AE editor.
//   dungeon_11290005  What's left to play of the lobbies (--pickups installs only this one): the two
//                     rooms fixed after the tours (Wayne's hideout, Aventurine), then three throne rooms
//                     heaped with gold and upgrades, then one floor. The script prints what the
//                     gold and the Statistics page's pickups must read after each room.
//   dungeon_11290006  Dace Arden's arena right after the first lobby, then a floor of thief bandits, for
//                     her skull bombs and their throwing knives (--projectiles installs only this one).
//   dungeon_11260003  S4: dungeon_11260001's campaign, but every texture taken compiled from
//                     HW2's res/assets.bin and packed as is.
//
// Each up to 017 starts with the Hammerwatch 2 level-50 player preset, fully upgraded; the
// preset spikes start on their own tier's player preset, as a player gets it.
//
// --remove deletes all twenty-nine .h1c files (and description .txt files) again.
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { applyEverythingFree, applyFullyUpgraded, campaignPresetById, defaultBossFight, shippedOrder, defaultDungeonBoss, defaultParameters, defaultWorld, generateDungeon, playerPresetById } from '../../src/generator'
import type { DungeonParameters, DungeonResult, GeneratedFile } from '../../src/generator'
import type { LobbyOptions } from '../../src/generator/config/parameters'
import { HW2_ROOMS } from '../../src/generator/custom/hw2/lobbies'
import { DIAMOND_VALUE, MAX_DIAMOND_COUNT, UPGRADE_KINDS, upgradeItemPath } from '../../src/generator/lobby/payout'
import type { UpgradeCounts } from '../../src/generator/lobby/payout'
import { LOBBY_TEMPLATES } from '../../src/generator/lobby/templates.generated'
import { aeAssetsDir } from '../../tests/aeInstall'
import { closureOf } from '../../tests/closure'
import { parseSlotLabel } from '../../src/generator/campaign'
import { installScenario } from '../../src/main/packer'
import { customFiles } from '../../src/main/custom/hw2/files'
import { aeBinSource, hw2CopyPlan } from '../../src/main/custom/hw2/copy'
import { hw2Sources } from '../../src/main/custom/hw2/detect'
import { hw2MusicFiles, isHw2MusicPath } from '../../src/main/custom/hw2/music'
import { planCopy } from '../../src/main/custom/copyPlan'
import { AE_SCRIPT_CLASSES, AE_SOUND_EVENTS } from '../../src/main/custom/aeRuntime.generated'
import { readLevel } from '../../src/generator/ae/levelReader'
import { renderLevel } from '../../src/generator/ae/levelWriter'

const AE = process.env.HWAE_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch Anniversary Edition'
const HW2 = process.env.HW2_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch 2'
const SEEDS = [11260001, 11260002, 11260003, 11260004, 11260005, 11260006, 11260007, 11260008, 11260009, 11260010, 11260011, 11260012, 11260013, 11260014, 11260015, 11260016, 11260017, 11260018, 11260019, 11260020, 11260021, 11260022, 11260023, 11290001, 11290002, 11290003, 11290004, 11290005, 11290006]

if (process.argv.includes('--remove')) {
  for (const seed of SEEDS) {
    for (const f of [`dungeon_${seed}.h1c`, `dungeon_${seed}_description.txt`]) {
      const p = join(AE, 'scenarios', f)
      if (existsSync(p)) {
        rmSync(p)
        console.log(`removed ${p}`)
      }
    }
  }
  process.exit(0)
}

const content = { sources: ['hw2' as const] }

/**
 * Every spike starts maxed out: the Players tab's Hammerwatch 2 "Endgame
 * (level 50)" bodies with every skill bought, since HW2's monsters hit far
 * harder than AE's and the spikes test loading, not balance.
 */
function maxed(p: DungeonParameters): DungeonParameters {
  return { ...p, playerTweaks: applyFullyUpgraded(playerPresetById('hw2-level-50')!.build()) }
}

function floorsCampaign(): DungeonParameters {
  const p = defaultParameters()
  p.themes = p.themes.map((t, i) => (i === 0 ? 'hw2_crypt' : i === 1 ? 'hw2_sewer' : i === 2 ? 'hw2_cave_dark' : t))
  p.floorMusic = p.themes.map((_, i) => (i === 0 ? 'hw2_crypt' : i === 2 ? 'hw2_caves_dark' : 'default'))
  p.levelMonsters = p.levelMonsters.map((pool, i) =>
    i === 0 ? ['hw2_troll_brute', 'hw2_tick'] : i === 1 ? ['hw2_rotten_footman', 'hw2_crab', 'hw2_rotten_sentry'] : i === 2 ? ['hw2_bat', 'hw2_horde_crawler', 'hw2_snake_asp'] : pool
  )
  p.lobbies = p.lobbies.map((l, i) => (i === 0 ? { ...l, music: 'hw2_town_day' } : l))
  p.boss = { ...p.boss, fights: p.boss.fights.map((f, i) => (i === 0 ? { ...f, arena: { ...f.arena, theme: 'hw2_obsidian', music: 'hw2_boss' } } : f)) }
  return maxed(p)
}

function worldCampaign(): DungeonParameters {
  const p = defaultParameters()
  p.world = {
    enabled: true,
    worlds: [{ ...defaultWorld(), biome: 'hw2_highlands', music: 'hw2_highlands_day', monsters: ['hw2_troll_brute', 'hw2_crab', 'hw2_tick'] }]
  }
  // the island right after the first lobby
  const order = p.levelOrder ?? []
  p.levelOrder = [...order.slice(0, 1), parseSlotLabel('W1')!, ...order.slice(1)]
  return maxed(p)
}

/** A maxed stock campaign with a World island right after the first lobby, its one boss `id`. */
function worldFor(id: string): DungeonParameters {
  const p = defaultParameters()
  p.world = { enabled: true, worlds: [{ ...defaultWorld(), buttons: 1, bossCount: 1, bossPool: [id] }] }
  const order = p.levelOrder ?? []
  p.levelOrder = [...order.slice(0, 1), parseSlotLabel('W1')!, ...order.slice(1)]
  return maxed(p)
}

/** `arenaFor(id)` with no cover pillars, and a pile of upgrades and potions on arrival (tier 0). */
function arenaLoadedFor(id: string): DungeonParameters {
  const p = arenaFor(id)
  const drops = [
    { item: 'upgrade_damage_2', count: 64 },
    { item: 'upgrade_defense_2', count: 40 },
    { item: 'upgrade_health_2', count: 20 },
    { item: 'upgrade_attackspeed_2', count: 20 },
    { item: 'potion_1', count: 10 },
    { item: 'potion_3', count: 10 },
    { item: 'health_4', count: 20 }
  ]
  p.boss = {
    ...p.boss,
    fights: p.boss.fights.map((f, i) =>
      i === 0
        ? {
            ...f,
            arena: {
              ...f.arena,
              cover: { ...f.arena.cover, density: 0 },
              waves: f.arena.waves.map((w, t) => (t === 0 ? { ...w, pickups: drops } : w))
            }
          }
        : f
    )
  }
  return p
}

/** `worldFor`, its island holding one each of `ids` (an exact lineup). */
function worldLineup(ids: string[]): DungeonParameters {
  const p = worldFor(ids[0])
  p.world!.worlds[0] = {
    ...p.world!.worlds[0],
    bossSelection: 'lineup',
    bossLineup: Object.fromEntries(ids.map((id) => [id, 1])),
    bossCount: ids.length
  }
  return p
}

/** A stock campaign on the HW2 level-1 preset, not upgraded, every price 0 (the long shop to try). */
function hw2ShopCampaign(): DungeonParameters {
  const p = defaultParameters()
  return { ...p, playerTweaks: applyEverythingFree(playerPresetById('hw2-level-1')!.build()) }
}

/** A maxed stock campaign whose floors 1.. are each held by one of `ids`. */
function floorBosses(ids: string[]): DungeonParameters {
  const p = defaultParameters()
  p.levelBoss = Array.from({ length: p.levels }, (_, i) =>
    i < ids.length ? { ...defaultDungeonBoss(), enabled: true, bossPool: [ids[i]] } : defaultDungeonBoss()
  )
  return maxed(p)
}

/** Floors 1–3 on HW2 themes, each with a third of the wider roster. */
function rosterCampaign(): DungeonParameters {
  const p = defaultParameters()
  p.themes = p.themes.map((t, i) => (i === 0 ? 'hw2_cave_dark' : i === 1 ? 'hw2_sewer' : i === 2 ? 'hw2_crypt' : t))
  const pools = [
    ['wolf_grey', 'boar', 'beetle_green', 'beetle_frost_ranged', 'spider_black', 'wasp', 'troll_shaman', 'maggot_giant', 'shambler_small', 'worg'],
    ['empire_footman', 'empire_crossbowman', 'empire_sage', 'pirate_raider', 'pirate_scout', 'thief_bandit', 'thief_hunter', 'thief_mage', 'corsair_captain'],
    ['horde_warrior', 'horde_ranger', 'horde_sorcerer', 'horde_necromancer', 'archon_punisher', 'archon_sniper', 'archon_wizard', 'wisp_fire', 'horde_guard']
  ]
  p.levelMonsters = p.levelMonsters.map((pool, i) => (i < pools.length ? pools[i].map((m) => `hw2_${m}`) : pool))
  return maxed(p)
}

/** `worldFor(id)`, and floor 1's boss `id` too. */
function floorAndWorldFor(id: string): DungeonParameters {
  const p = worldFor(id)
  p.levelBoss = Array.from({ length: p.levels }, (_, i) => ({ ...defaultDungeonBoss(), enabled: i === 0, bossPool: [id] }))
  return p
}

/** A maxed stock campaign whose first arena fights HW2 boss `id`, right after the first lobby. */
function arenaFor(id: string): DungeonParameters {
  const p = defaultParameters()
  p.boss = {
    ...p.boss,
    enabled: true,
    fights: p.boss.fights.map((f, i) => (i === 0 ? { ...f, arena: { ...f.arena, bossSelection: 'random', bossPool: [id], bossCount: 1 } } : f))
  }
  const order = p.levelOrder ?? []
  const ab1 = order.find((slot) => JSON.stringify(slot) === JSON.stringify(parseSlotLabel('AB1')))
  if (ab1 !== undefined) p.levelOrder = [order[0], ab1, ...order.slice(1).filter((slot) => slot !== ab1)]
  return maxed(p)
}

/** customFiles' copy, but every texture from assets.bin as compiled (S4). */
function compiledFiles(r: DungeonResult): GeneratedFile[] {
  const sources = hw2Sources(HW2)!
  const assets = r.customAssets.filter((p) => !isHw2MusicPath(p))
  const plan = planCopy({
    roots: assets,
    prefix: 'hw2/',
    source: sources.primary,
    plain: null,
    ae: aeBinSource(AE),
    aeClasses: new Set(AE_SCRIPT_CLASSES),
    aeEvents: new Set(AE_SOUND_EVENTS)
  })
  const music = hw2MusicFiles(sources.musicBank, r.customAssets.filter(isHw2MusicPath))
  const errors = [...plan.errors, ...music.errors]
  if (errors.length > 0) throw new Error(errors.join('; '))
  const compiled = plan.files.filter((f) => f.flag === 3).length
  console.log(`  S4: ${compiled} of ${plan.files.length} HW2 files arrive compiled`)
  return [...plan.files, ...music.files].map((f) => {
    const g: GeneratedFile = { path: f.path, content: Buffer.from(f.data).toString('base64'), encoding: 'base64' }
    if (f.flag === 3) g.packFlag = 3
    return g
  })
}

async function install(seed: number, params: DungeonParameters, compiled: boolean, keepSource = false, edit?: (files: GeneratedFile[]) => GeneratedFile[]): Promise<void> {
  const gen = generateDungeon(params, seed, content)
  if (!gen.ok) throw new Error(`${seed}: ${gen.errors.join('; ')}`)
  const r = gen as DungeonResult
  if (edit !== undefined) r.files = edit(r.files)
  let extra: GeneratedFile[]
  if (compiled) extra = compiledFiles(r)
  else {
    const custom = customFiles(r.customAssets, HW2, AE, 'install')
    if (custom.error !== undefined) throw new Error(custom.error)
    extra = custom.files
  }
  const result = await installScenario(AE, r.campaignName, [...r.files, ...extra], keepSource, r.assetOverrides)
  console.log(`${r.campaignName}: ${result.message} (${r.customAssets.length} HW2 roots, ${extra.length} HW2 files)`)
}

const asGenerated = (f: { path: string; data: Uint8Array }): GeneratedFile => ({
  path: f.path,
  content: Buffer.from(f.data).toString('base64'),
  encoding: 'base64'
})

/**
 * A maxed stock campaign whose first floor has some monsters swapped for HW2
 * units (ids and spots kept), carrying their copy, and the scripts of
 * `scriptsOf` too. The copy carries the HW2 script classes the units need
 * (scriptPlan.ts): AE compiles a scenario's scripts with its own, so if they
 * compile the units run.
 */
async function installUnitSpike(seed: number, label: string, swaps: Array<{ unit: string; count: number }>, scriptsOf: readonly string[] = []): Promise<void> {
  const p = maxed(defaultParameters())
  const gen = generateDungeon(p, seed)
  if (!gen.ok) throw new Error(gen.errors.join('; '))
  const r = gen as DungeonResult
  const plan = hw2CopyPlan(HW2, AE, swaps.map((s) => s.unit))!
  if (plan.errors.length > 0) throw new Error(plan.errors.join('; '))
  let files = plan.files
  if (scriptsOf.length > 0) {
    // every listed unit's scripts, in place of the swapped units' own (a superset)
    const scripts = hw2CopyPlan(HW2, AE, scriptsOf)!
    if (scripts.errors.length > 0) throw new Error(scripts.errors.join('; '))
    files = [...files.filter((x) => !x.path.startsWith('scripts/')), ...scripts.files.filter((x) => x.path.startsWith('scripts/'))]
  }
  // stem floor0 is written in play order as `NN_floor1.lvl`
  const floor = r.files.find((f) => /[/_]floor1\.lvl$/.test(f.path))!
  const parsed = readLevel(floor.content).level
  const actors = parsed.units.filter((u) => u.path.startsWith('actors/') && !u.path.includes('spawner'))
  let at = 0
  for (const { unit, count } of swaps) for (let i = 0; i < count && at < actors.length; i++) actors[at++].path = unit
  const scripts = files.filter((x) => x.path.startsWith('scripts/')).map((x) => x.path)
  console.log(`  ${label}: ${at} units swapped on floor 1, ${files.length} files, scripts: ${scripts.join(', ')}`)
  const out: GeneratedFile[] = [...r.files.map((f) => (f === floor ? { ...f, content: renderLevel(parsed) } : f)), ...files.map(asGenerated)]
  const result = await installScenario(AE, r.campaignName, out, false, r.assetOverrides)
  console.log(`${r.campaignName}: ${result.message}`)
}

const BOSSES = [
  'archibald_steelwill/boss_brother.unit', 'barrington/boss_barrington.unit', 'blight_the_horrible/boss_blight.unit',
  'commodore_sinkage/boss_sinkage.unit', 'dace_arden/boss_dace_arden.unit', 'doombringer/boss_doombringer.unit',
  'judge_supreme/boss_judge.unit', 'malgar/boss_malgar.unit', 'shock_widow/boss_shock_widow.unit'
].map((b) => `hw2/actors/bosses/${b}`)

/** The HW2 campaign presets to try, by id, in seed order from 018. */
const PRESET_SPIKES = ['hw2-classic-tier-1', 'hw2-classic-tier-4', 'hw2-twist-bonus', 'hw2-campaign', 'hw2-claude-boss-hunt', 'hw2-world-coastal-raid']

/**
 * A short run whose both lobbies are one HW2 room (custom/hw2/lobbies.ts): the first before floor 1
 * (blue teleporter), the second before the fight (red), with 10 000 gold and one of each upgrade
 * laid out, on the room's own HW2 music.
 */
function lobbyCampaign(room: string, music: string): DungeonParameters {
  const p = defaultParameters()
  p.levels = 2
  p.levelOrder = shippedOrder(2)
  p.lobbies = p.lobbies.map((l) => ({ ...l, preset: room, music, startingGold: 10000, upgrades: Object.fromEntries(Object.keys(l.upgrades).map((k) => [k, 1])) as typeof l.upgrades }))
  return p
}

const LOBBY_SPIKES: Array<[room: string, music: string]> = [
  ['hw2_throne_room', 'hw2_superbia_friendly'],
  ['hw2_hammer_village', 'hw2_town_day']
]

/** The rooms added 2026-12-23, by scenario: indoors, then outdoors, each on music that suits it. */
const TOURS: ReadonlyArray<ReadonlyArray<[room: string, music: string]>> = [
  [
    ['hw2_waynes_hideout', 'hw2_thieves_tower'],
    ['hw2_thieves_basement', 'hw2_thieves_tower'],
    ['hw2_petersons_cellar', 'hw2_town_day'],
    ['hw2_hammer_hideout', 'hw2_thieves_tower'],
    // confirmed 2026-12-23, so last
    ['hw2_black_tear_altar', 'hw2_crypt']
  ],
  [
    ['hw2_aridara_altar', 'hw2_desert'],
    ['hw2_bandit_camp', 'hw2_outside_day'],
    ['hw2_summer_shore', 'hw2_paradise'],
    ['hw2_mistdeep', 'hw2_fog_town'],
    ['hw2_aventurine', 'hw2_town_day'],
    ['hw2_sild', 'hw2_blackbarrow_day']
  ]
]

/** One lobby after another (`edit` sets each one's payout), then a single floor with the orb. */
function lobbiesThenFloor(rooms: ReadonlyArray<[room: string, music: string]>, edit: (i: number) => Partial<LobbyOptions>): DungeonParameters {
  const p = defaultParameters()
  p.levels = 1
  p.boss = { ...p.boss, enabled: false }
  p.lobbies = rooms.map(([preset, music], i) => ({ ...p.lobbies[0], preset, music, ...edit(i) }))
  p.levelOrder = [...rooms.map((_, index) => ({ kind: 'lobby' as const, index })), { kind: 'floor' as const, index: 0 }]
  return p
}

const each = (n: number): UpgradeCounts => Object.fromEntries(UPGRADE_KINDS.map((k) => [k, n])) as unknown as UpgradeCounts
const tour = (rooms: (typeof TOURS)[number]): DungeonParameters => lobbiesThenFloor(rooms, () => ({ startingGold: 10_000, upgrades: each(1) }))

//==============================================
// Overlapping pickups
//==============================================

/** What each of AE's money pickups gives (`GiveGold` in items/pickups/money/*.unit). */
const MONEY: Readonly<Record<string, number>> = {
  coin_copper_small: 1, coin_copper_medium: 5, coin_copper_large: 10,
  coin_silver_small: 3, coin_silver_medium: 13, coin_silver_large: 25,
  coin_gold_small: 5, coin_gold_medium: 27, coin_gold_large: 42, coin_bonus_chest: 20,
  diamond_small: 50, diamond_small_red: 100, diamond_small_gold: 1000,
  diamond: 250, diamond_red: 500, diamond_gold: 2500
}
const RED = 'items/pickups/money/diamond_red.unit'

interface Pile {
  what: string
  gold: number
  /** px */
  units: Array<{ path: string; x: number; y: number }>
}

/** `n` of each of `paths`, all on one pixel. */
const stacked = (paths: readonly string[], n: number, x: number, y: number): Pile['units'] =>
  paths.flatMap((path) => Array.from({ length: n }, () => ({ path, x, y })))

/** The second room's piles, up the throne hall's carpet from the arrival. */
function piles(): Pile[] {
  const upgrades = UPGRADE_KINDS.map(upgradeItemPath)
  const money = Object.keys(MONEY).map((m) => `items/pickups/money/${m}.unit`)
  return [
    { what: '500 red diamonds on one pixel', gold: 500 * 500, units: stacked([RED], 500, 0, -400) },
    {
      what: '1000 red diamonds, 40 x 25, 2 px apart',
      gold: 1000 * 500,
      units: Array.from({ length: 1000 }, (_, i) => ({ path: RED, x: -39 + 2 * (i % 40), y: -524 + 2 * Math.floor(i / 40) }))
    },
    { what: '25 of each of the 12 upgrades on one pixel', gold: 0, units: stacked(upgrades, 25, 0, -590) },
    { what: '20 of each of the 16 coins and diamonds on one pixel', gold: 20 * Object.values(MONEY).reduce((a, b) => a + b, 0), units: stacked(money, 20, 0, -660) },
    { what: '200 red diamonds and 5 of each upgrade on one pixel', gold: 200 * 500, units: [...stacked([RED], 200, 0, -730), ...stacked(upgrades, 5, 0, -730)] }
  ]
}

/** The rooms changed after the tours were played, to see again before the pickups. */
const RETEST: ReadonlyArray<[room: string, music: string]> = [
  ['hw2_waynes_hideout', 'hw2_thieves_tower'],
  ['hw2_aventurine', 'hw2_town_day']
]

/** Lay the piles in the second throne room, checking the party can stand on every one. */
function layPiles(files: GeneratedFile[]): GeneratedFile[] {
  const file = files.find((f) => f.path.endsWith(`_lobby${RETEST.length + 2}.lvl`))
  const assets = aeAssetsDir()
  if (file === undefined || assets === null) throw new Error('pickups: no second throne room, or no AE extract to check it against')
  const { level } = readLevel(file.content)
  for (const p of piles()) for (const u of p.units) level.addUnit(u.path, u.x, u.y)
  // the room as authored: a built lobby's arrival carries a StartID
  const room = readLevel(LOBBY_TEMPLATES.find((t) => t.id === 'hw2_throne_room')!.lvl).level
  const closure = closureOf(room, HW2_ROOMS.find((r) => r.id === 'hw2_throne_room')!.closedWithin, assets)
  const out = level.units.filter((u) => u.path.startsWith('items/pickups/') && !closure.reaches(u.x, u.y))
  if (out.length > 0) throw new Error(`pickups: ${out.length} out of reach, first at ${out[0].x},${out[0].y}`)
  return files.map((f) => (f === file ? { ...f, content: renderLevel(level) } : f))
}

async function installPickups(seed: number): Promise<void> {
  // the rooms to see again, then the app's own payout, the piles, and the most gold the app allows
  const payouts = [
    ...RETEST.map(() => ({ startingGold: 10_000, upgrades: each(1) })),
    { startingGold: 1_000_000, upgrades: each(10) },
    { startingGold: 0, upgrades: each(0) },
    { startingGold: MAX_DIAMOND_COUNT * DIAMOND_VALUE, upgrades: each(0) }
  ]
  const rooms = payouts.map((_, i): [string, string] => RETEST[i] ?? ['hw2_throne_room', 'hw2_superbia_friendly'])
  // what's read back from the levels as installed, not what was asked for
  const counts: Array<{ gold: number; pickups: number }> = []
  await install(seed, lobbiesThenFloor(rooms, (i) => payouts[i]), false, false, (files) => {
    const laid = layPiles(files)
    payouts.forEach((_, i) => {
      const level = readLevel(laid.find((f) => f.path.endsWith(`_lobby${i + 1}.lvl`))!.content).level
      const items = level.units.filter((u) => u.path.startsWith('items/pickups/'))
      counts.push({ pickups: items.length, gold: items.reduce((sum, u) => sum + (MONEY[/money\/(\w+)\.unit$/.exec(u.path)?.[1] ?? ''] ?? 0), 0) })
    })
    return laid
  })
  for (const p of piles()) console.log(`  room ${RETEST.length + 2}: ${p.what}: ${p.units.length} pickups, ${p.gold} gold`)
  let [gold, pickups] = [0, 0]
  counts.forEach((c, i) => {
    gold += c.gold
    pickups += c.pickups
    console.log(`  room ${i + 1}: ${c.pickups} pickups, ${c.gold} gold; so far ${pickups} pickups, ${gold} gold`)
  })
}

async function installLobbies(): Promise<void> {
  for (const [i, [room, music]] of LOBBY_SPIKES.entries()) await install(SEEDS[23 + i], lobbyCampaign(room, music), false, true)
}

async function installTours(): Promise<void> {
  for (const [i, rooms] of TOURS.entries()) await install(SEEDS[25 + i], tour(rooms), false, true)
}

/** Dace Arden first, then floors of nothing but thief bandits. */
function projectiles(): DungeonParameters {
  const p = arenaFor('hw2_dace_arden')
  p.levelMonsters = p.levelMonsters.map(() => ['hw2_thief_bandit'])
  return p
}

if (process.argv.includes('--projectiles')) {
  await install(SEEDS[28], projectiles(), false)
  process.exit(0)
}

if (process.argv.includes('--pickups')) {
  await installPickups(SEEDS[27])
  process.exit(0)
}

if (process.argv.includes('--tours')) {
  await installTours()
  process.exit(0)
}

if (process.argv.includes('--lobbies')) {
  await installLobbies()
  process.exit(0)
}

if (process.argv.includes('--presets')) {
  for (const [i, id] of PRESET_SPIKES.entries()) await install(SEEDS[17 + i], campaignPresetById(id)!.build(), false)
  process.exit(0)
}

await install(SEEDS[0], floorsCampaign(), false)
await install(SEEDS[1], worldCampaign(), false)
await install(SEEDS[2], floorsCampaign(), true)
await installUnitSpike(SEEDS[3], 'S2', [{ unit: 'hw2/actors/beasts/wolves/wolf_grey.unit', count: 3 }])
await installUnitSpike(SEEDS[4], 'S5', [{ unit: 'hw2/actors/bosses/commodore_sinkage/boss_sinkage.unit', count: 1 }], BOSSES)
await install(SEEDS[5], arenaFor('hw2_sinkage'), false)
// the four likely to stall without their HW2 arena, one scenario each: a boss that can't
// be killed keeps its arena's exit shut, and would block any arena after it
await install(SEEDS[6], arenaFor('hw2_blight'), false)
await install(SEEDS[7], arenaFor('hw2_doombringer'), false)
await install(SEEDS[8], arenaFor('hw2_barrington'), false)
await install(SEEDS[9], arenaFor('hw2_archibald'), false)
await install(SEEDS[10], worldFor('hw2_doombringer'), false)
await install(SEEDS[11], floorAndWorldFor('hw2_blight'), false)
await install(SEEDS[12], rosterCampaign(), false)
await install(SEEDS[13], arenaLoadedFor('hw2_doombringer'), false)
await install(SEEDS[14], floorBosses(['hw2_sinkage', 'hw2_shock_widow', 'hw2_dace_arden', 'hw2_barrington']), false)
await install(SEEDS[15], worldLineup(['hw2_sinkage', 'hw2_shock_widow', 'hw2_dace_arden', 'hw2_barrington']), false)
await install(SEEDS[16], hw2ShopCampaign(), false)
for (const [i, id] of PRESET_SPIKES.entries()) await install(SEEDS[17 + i], campaignPresetById(id)!.build(), false)
await installLobbies()
await installTours()
await installPickups(SEEDS[27])
await install(SEEDS[28], projectiles(), false)
