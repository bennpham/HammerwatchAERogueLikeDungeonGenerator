import { describe, expect, it } from 'vitest'
import {
  AE_ONLY,
  CAMPAIGN_PRESETS,
  HW2_CAMPAIGN_PRESETS,
  HW2_PRESET_SECTIONS,
  bossFights,
  campaignPresetById,
  generateDungeon,
  parseParametersTxt,
  serializeParametersTxt,
  validateParameters,
  worldList
} from '../src/generator'
import type { DungeonParameters, DungeonResult } from '../src/generator'
import { floorBoss, worldBossCount } from '../src/generator/config/parameters'
import { isKnownFloorPoolKey, isKnownMonsterKey, monsterCap, parseMonsterKey } from '../src/generator/objects/monsterTypes'
import { TIER_PLAYER_PRESET, tierPlayerTweaks } from '../src/generator/custom/hw2/presets/common'
import type { Hw2Tier } from '../src/generator/custom/hw2/presets/common'
import { HW2_TOWN_GOLD } from '../src/generator/custom/hw2/presets/campaign'
import { castleDef, desertDef, shaftlockeDef } from '../src/generator/config/campaignModePresets'
import type { CampaignModeDef } from '../src/generator/config/campaignModePresets'
import { CHAIN_BY_KEY, PLAYER_STOCK, addedTiers, skillKey } from '../src/generator/players'
import { levelsOf, scriptsOf, stemOfPath, strParam } from './ae'
import { HW2_CONTENT } from './hw2Install'

const TIERS: readonly Hw2Tier[] = [1, 2, 3, 4]

/** The tier whose player preset `params` starts on, if any. */
function tierOf(params: DungeonParameters): Hw2Tier | undefined {
  return TIERS.find((t) => JSON.stringify(sorted(params.playerTweaks ?? {})) === JSON.stringify(sorted(tierPlayerTweaks(t))))
}

function sorted(o: Record<string, number>): [string, number][] {
  return Object.entries(o).sort(([a], [b]) => a.localeCompare(b))
}

/**
 * Every monster key a preset spawns up to a cap: floor pools, waves, floor
 * bosses' waves, islands. (A mystery button spawns its own counts.)
 */
function cappedKeys(params: DungeonParameters): string[] {
  const keys = params.levelMonsters.flat()
  for (const fight of bossFights(params.boss)) for (const w of fight.arena.waves) keys.push(...w.monsters)
  for (let i = 0; i < params.levels; i++) for (const w of floorBoss(params, i)?.waves ?? []) keys.push(...w.monsters)
  for (const world of worldList(params.world)) keys.push(...world.monsters)
  return keys
}

/** Every boss a dungeon floor or an island may roll. */
function floorAndWorldBosses(params: DungeonParameters): string[] {
  const ids: string[] = []
  for (let i = 0; i < params.levels; i++) {
    const boss = floorBoss(params, i)
    if (boss === undefined) continue
    ids.push(...boss.bossPool, ...Object.keys(boss.bossLineup ?? {}))
  }
  for (const world of worldList(params.world)) ids.push(...world.bossPool, ...Object.keys(world.bossLineup ?? {}))
  return ids
}

function expectClosed(result: DungeonResult, label: string): void {
  const levels = levelsOf(result)
  const files = new Set(result.files.map((f) => f.path))
  for (const [stem, level] of levels) {
    for (const exit of scriptsOf(level, 'LevelExit')) {
      const path = strParam(exit, 'Level')!
      const start = strParam(exit, 'StartID')!
      expect(files.has(path), `${label}: ${stem} exits to missing ${path}`).toBe(true)
      expect(stemOfPath(path), `${label}: ${stem}`).toBe(start)
    }
  }
}

describe('the Hammerwatch 2 campaign presets', () => {
  it('keep out of the stock list, each in a known subsection, every subsection used', () => {
    const ids = [...CAMPAIGN_PRESETS, ...HW2_CAMPAIGN_PRESETS].map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const p of CAMPAIGN_PRESETS) expect(p.source, p.id).toBeUndefined()
    const sections = HW2_PRESET_SECTIONS.map((s) => s.id)
    for (const p of HW2_CAMPAIGN_PRESETS) {
      expect(p.group, p.id).toBe('hw2')
      expect(p.source, p.id).toBe('hw2')
      expect(sections, p.id).toContain(p.section)
      expect(campaignPresetById(p.id), p.id).toBe(p)
    }
    for (const s of sections) expect(HW2_CAMPAIGN_PRESETS.some((p) => p.section === s), s).toBe(true)
  })

  it('run Classic: Tiers on the four HW2 player presets, in order', () => {
    const tiers = HW2_CAMPAIGN_PRESETS.filter((p) => p.section === 'classicTiers')
    expect(tiers.map((p) => tierOf(p.build()))).toEqual([...TIERS])
    expect(Object.values(TIER_PLAYER_PRESET)).toEqual(['hw2-level-1', 'hw2-level-10', 'hw2-level-25', 'hw2-level-50'])
  })

  it('twist each stock classic: its floors and rooms as they ship, plus HW2 monsters and bosses, one tier each', () => {
    const twists = HW2_CAMPAIGN_PRESETS.filter((p) => p.section === 'classicTwists')
    expect(twists.map((p) => p.id)).toEqual(['hw2-twist-castle', 'hw2-twist-desert', 'hw2-twist-shaftlocke', 'hw2-twist-bonus'])
    expect(twists.map((p) => tierOf(p.build()))).toEqual([...TIERS])
    for (const preset of twists) {
      const params = preset.build()
      const stock = campaignPresetById(preset.id.replace('hw2-twist-', ''))!.build()
      expect(params.themes, preset.id).toEqual(stock.themes)
      expect(params.floorMusic, preset.id).toEqual(stock.floorMusic)
      expect(params.levelOrder, preset.id).toEqual(stock.levelOrder)
      expect(params.mysteryButtons, preset.id).toEqual(stock.mysteryButtons)
      expect(params.lobbies.map((l) => l.preset), preset.id).toEqual(stock.lobbies.map((l) => l.preset))
      params.levelMonsters.forEach((pool, i) => {
        for (const key of stock.levelMonsters[i]) expect(pool, `${preset.id} floor ${i + 1}`).toContain(key)
        expect(pool.some((k) => k.startsWith('hw2_')), `${preset.id} floor ${i + 1}`).toBe(true)
      })
      const [fight] = bossFights(params.boss)
      const [stockFight] = bossFights(stock.boss)
      for (const id of stockFight.arena.bossPool) expect(fight.arena.bossPool, preset.id).toContain(id)
      expect(fight.arena.bossPool.some((id) => id.startsWith('hw2_')), preset.id).toBe(true)
    }
  })

  // the HW2 rooms (custom/hw2/lobbies.ts), one pair a tier and one an act (2026-12-23)
  describe('lobbies', () => {
    const rooms = (id: string) => campaignPresetById(id)!.build().lobbies.map((l) => l.preset)

    it('gives each Classic Tier two rooms of its own', () => {
      expect(TIERS.map((tier) => rooms(`hw2-classic-tier-${tier}`))).toEqual([
        ['hw2_hammer_village', 'hw2_hammer_hideout'],
        ['hw2_aventurine', 'hw2_thieves_basement'],
        ['hw2_sild', 'hw2_black_tear_altar'],
        ['hw2_mistdeep', 'hw2_throne_room']
      ])
    })

    it('starts the Hammerwatch 2 Campaign in the village, a room of its act’s country before every fight', () => {
      expect(rooms('hw2-campaign')).toEqual(['hw2_hammer_village', 'hw2_hammer_hideout', 'hw2_waynes_hideout', 'hw2_thieves_basement', 'hw2_sild', 'hw2_throne_room'])
    })

    it('leaves the throwbacks in their stock towns, and the Claude presets in their own rooms', () => {
      for (const [id, def] of [['hw2-campaign-castle', castleDef], ['hw2-campaign-shaftlocke', shaftlockeDef], ['hw2-campaign-desert', desertDef]] as const) {
        expect(new Set(rooms(id)), id).toEqual(new Set([def().town]))
      }
      for (const preset of HW2_CAMPAIGN_PRESETS.filter((p) => p.section === 'claude' || p.section === 'claudeWorld')) {
        expect(rooms(preset.id).some((r) => r.startsWith('hw2_')), preset.id).toBe(false)
      }
    })
  })

  describe('Campaign Mode', () => {
    const MODE = HW2_CAMPAIGN_PRESETS.filter((p) => p.section === 'campaign')
    const STOCK: Record<string, () => CampaignModeDef> = {
      'hw2-campaign-castle': castleDef,
      'hw2-campaign-shaftlocke': shaftlockeDef,
      'hw2-campaign-desert': desertDef
    }

    it('starts all four on the level-1 party, four floors an act, with the HW2 towns’ gold', () => {
      expect(MODE.map((p) => p.id)).toEqual(['hw2-campaign', 'hw2-campaign-castle', 'hw2-campaign-shaftlocke', 'hw2-campaign-desert'])
      for (const preset of MODE) {
        const params = preset.build()
        const fights = bossFights(params.boss).length
        expect(tierOf(params), preset.id).toBe(1)
        expect(params.levels, preset.id).toBe(fights * 4)
        expect(params.lobbies.map((l) => l.startingGold), preset.id).toEqual(HW2_TOWN_GOLD.slice(0, fights + 1))
      }
    })

    it('keeps each throwback’s stock floors and bosses, HW2 on top', () => {
      for (const [id, def] of Object.entries(STOCK)) {
        const params = campaignPresetById(id)!.build()
        const fights = bossFights(params.boss)
        def().acts.forEach((act, a) => {
          act.monsters.forEach((pool, f) => {
            const floor = params.levelMonsters[a * 4 + f]
            for (const key of pool) expect(floor, `${id} act ${a + 1} floor ${f + 1}`).toContain(key)
            expect(params.themes[a * 4 + f]).toBe(act.themes[f])
          })
          expect(params.levelMonsters[a * 4 + 3].some((k) => k.startsWith('hw2_')), `${id} act ${a + 1}`).toBe(true)
          for (const boss of act.bossPool) expect(fights[a].arena.bossPool).toContain(boss)
          if (a > 0) expect(fights[a].arena.bossPool.some((b) => b.startsWith('hw2_')), `${id} act ${a + 1}`).toBe(true)
        })
      }
    })

    it('climbs the Hammerwatch 2 Campaign from Sinkage to Blight or Doombringer', () => {
      const fights = bossFights(campaignPresetById('hw2-campaign')!.build().boss)
      expect(fights.map((f) => f.arena.bossPool)).toEqual([
        ['hw2_sinkage'],
        ['hw2_barrington'],
        ['hw2_dace_arden', 'hw2_shock_widow'],
        ['hw2_malgar', 'hw2_judge_supreme'],
        ['hw2_blight', 'hw2_doombringer']
      ])
    })

    it('keeps the throwbacks’ stock floor music, with HW2 towns and boss fights', () => {
      for (const id of Object.keys(STOCK)) {
        const params = campaignPresetById(id)!.build()
        expect((params.floorMusic ?? []).some((m) => m.startsWith('hw2_')), id).toBe(false)
        expect(params.lobbies.map((l) => l.music), id).toEqual(['hw2_town_day', ...params.lobbies.slice(1).map(() => 'hw2_at_the_gates')])
        for (const f of bossFights(params.boss)) expect(f.arena.music, id).toBe('hw2_boss')
      }
    })

    // the HW2 shop's prices climb to tier 99 (players/hw2Shop.ts)
    it('pays enough by each town to buy a class’s health, mana, armor and main attack well past stock', () => {
      const tweaks = tierPlayerTweaks(1)
      const costTo = (tier: number): number =>
        Math.max(
          ...PLAYER_STOCK.classes.map((c) => {
            const prefix = c.skills[0].path.split('/').pop()!.split('_')[0]
            const main = [...CHAIN_BY_KEY.keys()].find((k) => k.startsWith(`${c.skills[0].path.split('/').pop()!.replace('.sval', '')}:`) && /dmg|damage/.test(k))!
            return [`${prefix}_misc_health`, `${prefix}_misc_mana`, `${prefix}_misc_armor:1`, main].reduce((sum, key) => {
              const stock = CHAIN_BY_KEY.get(key)!.chain.tiers
              for (let t = 0; t < Math.min(tier, stock.length); t++) sum += tweaks[skillKey(key, t + 1, 'cost')] ?? stock[t].cost?.stock ?? 0
              for (const added of addedTiers(key, tweaks)) if (added.tier <= tier) sum += added.values.cost ?? 0
              return sum
            }, 0)
          })
        )
      const TARGET = [6, 10, 13, 16, 20, 25]
      let total = 0
      HW2_TOWN_GOLD.forEach((gold, t) => {
        total += gold
        expect(total, `town ${t + 1}`).toBeGreaterThanOrEqual(costTo(TARGET[t]))
      })
    })
  })

  describe('Claude Generated', () => {
    // HW2's soundtrack throughout (asked 2026-11-28), on AE-themed floors too
    it('plays only Hammerwatch 2 music: floors, islands, towns and boss fights', () => {
      for (const preset of HW2_CAMPAIGN_PRESETS.filter((p) => p.section === 'claude' || p.section === 'claudeWorld')) {
        const params = preset.build()
        const tracks = [
          ...(params.floorMusic ?? []),
          ...params.lobbies.map((l) => l.music),
          ...bossFights(params.boss).map((f) => f.arena.music),
          ...(preset.section === 'claudeWorld' ? (params.world?.worlds ?? []).map((w) => w.music) : [])
        ]
        for (const m of tracks) expect(m, preset.id).toMatch(/^hw2_/)
      }
    })

    it('lists each subsection alphabetically', () => {
      for (const section of ['claude', 'claudeWorld']) {
        const labels = HW2_CAMPAIGN_PRESETS.filter((p) => p.section === section).map((p) => p.label)
        expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b)))
      }
    })

    it('Boss Hunt: a boss on every floor, AE’s first, Blight last, Doombringer in the arena', () => {
      const params = campaignPresetById('hw2-claude-boss-hunt')!.build()
      const bosses = Array.from({ length: params.levels }, (_, i) => Object.keys(floorBoss(params, i)?.bossLineup ?? {}))
      expect(bosses.every((b) => b.length === 1)).toBe(true)
      expect(bosses.slice(0, 4).flat().every((b) => b.startsWith('boss_'))).toBe(true)
      expect(bosses.slice(4).flat().every((b) => b.startsWith('hw2_'))).toBe(true)
      expect(bosses.at(-1)).toEqual(['hw2_blight'])
      expect(bossFights(params.boss)[0].arena.bossPool).toEqual(['hw2_doombringer'])
      expect(tierOf(params)).toBe(4)
    })

    it('Pandemonium: a pack of AE and HW2 bosses together on every floor, six in the arena, more gold', () => {
      const params = campaignPresetById('hw2-claude-pandemonium')!.build()
      for (let i = 0; i < params.levels; i++) {
        const lineup = floorBoss(params, i)!.bossLineup ?? {}
        const ids = Object.keys(lineup)
        expect(Object.values(lineup).reduce((a, b) => a + (b ?? 0), 0), `floor ${i + 1}`).toBeGreaterThanOrEqual(3)
        expect(ids.some((b) => b.startsWith('hw2_')) && ids.some((b) => b.startsWith('boss_')), `floor ${i + 1}`).toBe(true)
      }
      // Dace Arden and three Knights, the user's example
      expect(floorBoss(params, 1)!.bossLineup).toEqual({ hw2_dace_arden: 1, boss_knight: 3 })
      const [fight] = bossFights(params.boss)
      expect(fight.arena.bossSelection).toBe('lineup')
      expect(Object.values(fight.arena.bossLineup ?? {}).reduce((a, b) => a + (b ?? 0), 0)).toBe(6)
      expect(fight.arena.bossLineup?.hw2_judge_supreme).toBe(1)
      expect(params.lobbies.map((l) => l.startingGold)).toEqual([450000, 750000])
      expect(tierOf(params)).toBe(4)
    })

    it('Bounty Isles: no buttons, four bosses an island, AE’s and HW2’s together, Doombringer in the arena', () => {
      const params = campaignPresetById('hw2-world-bounty-isles')!.build()
      for (const w of worldList(params.world)) {
        expect(w.buttons).toBe(0)
        expect(w.bossSelection).toBe('lineup')
        const ids = Object.keys(w.bossLineup ?? {})
        expect(Object.values(w.bossLineup ?? {}).reduce((a, b) => a + (b ?? 0), 0)).toBe(4)
        expect(ids.some((b) => b.startsWith('hw2_')) && ids.some((b) => b.startsWith('boss_'))).toBe(true)
      }
      expect(bossFights(params.boss)[0].arena.bossPool).toEqual(['hw2_doombringer'])
      expect(params.lobbies.map((l) => l.startingGold)).toEqual([450000, 750000])
      expect(tierOf(params)).toBe(4)
    })

    it('never times a floor or island that Malgar or Doombringer may hold (a clock runs out on either)', () => {
      const slow = ['hw2_malgar', 'hw2_doombringer']
      for (const preset of HW2_CAMPAIGN_PRESETS) {
        const params = preset.build()
        for (let i = 0; i < params.levels; i++) {
          const boss = floorBoss(params, i)
          const ids = boss === undefined ? [] : [...boss.bossPool, ...Object.keys(boss.bossLineup ?? {})]
          if (ids.some((b) => slow.includes(b))) expect(params.levelTimers?.[i]?.enabled ?? false, `${preset.id} floor ${i + 1}`).toBe(false)
        }
        for (const w of worldList(params.world)) {
          const ids = [...w.bossPool, ...Object.keys(w.bossLineup ?? {})]
          if ((w.bossCount ?? 1) > 0 && ids.some((b) => slow.includes(b))) expect(w.timer?.enabled ?? false, preset.id).toBe(false)
        }
      }
    })

    it('keeps the open-world islands to the family’s safe limits, on HW2 biomes', () => {
      for (const preset of HW2_CAMPAIGN_PRESETS.filter((p) => p.section === 'claudeWorld')) {
        const worlds = worldList(preset.build().world)
        expect(worlds.length, preset.id).toBeGreaterThan(0)
        for (const w of worlds) {
          expect(w.biome.startsWith('hw2_'), preset.id).toBe(true)
          expect(Math.max(w.maxWidth, w.maxHeight), preset.id).toBeLessThanOrEqual(256)
          // one boss an island, but Bounty Isles' bosses are the point: each takes its own site
          expect(worldBossCount(w), preset.id).toBeLessThanOrEqual(preset.id === 'hw2-world-bounty-isles' ? 4 : 1)
          expect(w.hub, preset.id).toBe('camp')
          expect(w.plateaus ?? 0, preset.id).toBe(0)
        }
      }
    })
  })

  for (const preset of HW2_CAMPAIGN_PRESETS) {
    describe(preset.id, () => {
      const params = preset.build()

      it('builds a fresh object every call', () => {
        const again = preset.build()
        expect(again).toEqual(params)
        expect(again).not.toBe(params)
      })

      it('validates clean with Hammerwatch 2 loaded, and not without it', () => {
        expect(validateParameters(params, HW2_CONTENT)).toMatchObject({ errors: [], warnings: [] })
        expect(validateParameters(params, AE_ONLY).errors.length).toBeGreaterThan(0)
      })

      it('starts on one of the HW2 player presets', () => {
        expect(tierOf(params)).toBeDefined()
      })

      it('names only known monsters, each with a cap, and offers bosses only where they may stand', () => {
        for (const key of params.levelMonsters.flat()) expect(isKnownFloorPoolKey(key), key).toBe(true)
        for (const key of cappedKeys(params)) {
          expect(isKnownMonsterKey(key) || isKnownFloorPoolKey(key), key).toBe(true)
          expect(monsterCap(params.monsterMax, parseMonsterKey(key).id), key).toBeGreaterThan(0)
        }
        for (const button of params.mysteryButtons ?? []) {
          for (const m of button.monsters) expect(isKnownMonsterKey(m.monster), `${button.name}: ${m.monster}`).toBe(true)
        }
        // Doombringer perches in arenas (and on islands' ends), Archibald fights nowhere
        expect(JSON.stringify(params)).not.toContain('hw2_archibald')
        for (let i = 0; i < params.levels; i++) expect(floorBoss(params, i)?.bossPool ?? [], `floor ${i + 1}`).not.toContain('hw2_doombringer')
        expect(floorAndWorldBosses(params).every((id) => id !== 'hw2_archibald')).toBe(true)
      })

      it('keeps an escape floor a battlement maze, as the stock ones', () => {
        const last = params.levels - 1
        if (params.levelOrder?.at(-1)?.kind !== 'floor' || params.levelTimers?.[last]?.enabled !== true) return
        const pool = params.levelMonsters[last]
        const share = pool.filter((id) => id === 'tower_battlement_empty').length / pool.length
        expect(share).toBeGreaterThan(0.4)
        expect(share).toBeLessThan(0.5)
      })

      it('round-trips through parameters.txt unchanged', () => {
        const reparsed = parseParametersTxt(serializeParametersTxt(params))
        expect(reparsed.unknownKeys).toEqual([])
        expect(reparsed.params).toEqual(params)
      })

      it('generates a campaign whose every exit lands somewhere', () => {
        const result = generateDungeon(preset.build(), 31337, HW2_CONTENT)
        expect(result.ok, result.ok ? '' : result.errors.join(' ')).toBe(true)
        if (result.ok) expectClosed(result, preset.id)
      }, 60_000)
    })
  }
})
