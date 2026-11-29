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
import { floorBoss } from '../src/generator/config/parameters'
import { isKnownFloorPoolKey, isKnownMonsterKey, monsterCap, parseMonsterKey } from '../src/generator/objects/monsterTypes'
import { TIER_PLAYER_PRESET, tierPlayerTweaks } from '../src/generator/custom/hw2/presets/common'
import type { Hw2Tier } from '../src/generator/custom/hw2/presets/common'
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
