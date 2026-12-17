import { describe, expect, it } from 'vitest'
import { defaultParameters } from '../src/generator/config/parameters'
import { parseParametersTxt, serializeParametersTxt } from '../src/generator/config/configFile'
import { generateDungeon } from '../src/generator'
import type { DungeonResult } from '../src/generator'
import { MONSTER_TYPES, monsterCap } from '../src/generator/objects/monsterTypes'
import { hw2CopyPlan } from '../src/main/custom/hw2/copy'
import { MAX_SOUND_SOURCES } from '../src/main/custom/copyPlan'
import { AE_ROOT } from './aeInstall'
import { levelsOf } from './ae'
import { HAS_HW2, HW2_CONTENT, HW2_ROOT, danglingPaths } from './hw2Install'
import { plainParameters } from './params'

const HW2 = MONSTER_TYPES.filter((t) => t.source === 'hw2')

describe('Hammerwatch 2 monster caps', () => {
  it('keep stock caps as they were and give custom ones their defaults', () => {
    expect(monsterCap({}, 'skeleton_warrior')).toBe(0)
    expect(monsterCap({ skeleton_warrior: 7 }, 'skeleton_warrior')).toBe(7)
    expect(monsterCap({}, 'hw2_troll_brute')).toBe(HW2.find((t) => t.id === 'hw2_troll_brute')!.defaultMax)
    expect(monsterCap({ hw2_troll_brute: 0 }, 'hw2_troll_brute')).toBe(0)
  })

  it("leave the defaults and a stock campaign's parameters.txt free of HW2 keys", () => {
    const p = defaultParameters()
    expect(Object.keys(p.monsterMax).some((k) => k.startsWith('hw2_'))).toBe(false)
    expect(serializeParametersTxt(p)).not.toMatch(/hw2_/)
  })

  it('write an HW2 cap once it is set off its default, and read it back', () => {
    const p = defaultParameters()
    p.monsterMax = { ...p.monsterMax, hw2_tick: 3 }
    const txt = serializeParametersTxt(p)
    expect(txt).toMatch(/^max_hw2_tick=3$/m)
    expect(txt).not.toMatch(/max_hw2_crab/)
    expect(parseParametersTxt(txt).params.monsterMax.hw2_tick).toBe(3)
  })
})

describe('Hammerwatch 2 monsters on a floor', () => {
  function withPool(pool: string[]) {
    const p = plainParameters()
    p.levels = 1
    p.themes = p.themes.slice(0, 1)
    p.levelMonsters = [pool]
    p.lobbies = []
    p.boss = { ...p.boss, enabled: false }
    return p
  }

  it('spawn at their default caps and list their units for the install', () => {
    const gen = generateDungeon(withPool(['hw2_troll_brute', 'hw2_tick']), 21, HW2_CONTENT)
    expect(gen.ok, gen.ok ? '' : gen.errors.join('; ')).toBe(true)
    const r = gen as DungeonResult
    const units = levelsOf(r).get('floor0')!.units.map((u) => u.path)
    expect(units.some((p) => p.startsWith('hw2/actors/beasts/trolls/'))).toBe(true)
    expect(units.some((p) => p.startsWith('hw2/actors/beasts/ticks/'))).toBe(true)
    expect(r.customAssets.some((p) => p.startsWith('hw2/actors/'))).toBe(true)
  })

  it('need Hammerwatch 2 loaded', () => {
    expect(generateDungeon(withPool(['hw2_crab']), 21).ok).toBe(false)
  })
})

describe.skipIf(!HAS_HW2)('copying Hammerwatch 2 monsters', () => {
  it('copies every curated monster whole, with no script class AE lacks', async () => {
    const roots = HW2.flatMap((t) => t.tiers)
    const plan = hw2CopyPlan(HW2_ROOT, AE_ROOT, roots)!
    expect(plan.errors).toEqual([])
    const shipped = new Set(plan.files.map((f) => f.path))
    for (const r of roots) expect(shipped.has(r), r).toBe(true)
    expect(danglingPaths(plan, AE_ROOT)).toEqual([])
    // HW2's own tables are stripped from what ships
    const dec = new TextDecoder()
    for (const f of plan.files.filter((x) => x.path.endsWith('.unit') || x.path.endsWith('.inc'))) {
      expect(dec.decode(f.data), f.path).not.toMatch(/<string name="(team|loot|gore)">/)
    }
    // their sounds: every bank entry a file names is in the bank, every sample it lists ships
    const bank = dec.decode(plan.files.find((f) => f.path === 'hw2/sounds/sounds.sbnk')!.data)
    const entries = new Set([...bank.matchAll(/<sound [^>]*name="([^"]+)"/g)].map((m) => m[1]))
    expect(entries.size).toBeGreaterThan(100)
    for (const m of bank.matchAll(/<sound [^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/sound>/g)) {
      expect((m[2].match(/<source /g) ?? []).length, m[1]).toBeLessThanOrEqual(MAX_SOUND_SOURCES)
    }
    const named = new Set(plan.files.flatMap((f) => [...dec.decode(f.data).matchAll(/hw2\/sounds\/sounds\.sbnk:(\w+)/g)].map((m) => m[1])))
    for (const n of named) expect(entries.has(n), n).toBe(true)
    // armor and resistances fit AE's damage (÷5): the Rotten Templar's 200 armor and poison
    // resistance ship as 40, its attacks' armor penetration as HW2 wrote it
    const templar = dec.decode(plan.files.find((f) => f.path === 'hw2/actors/undead/rotten/rotten_templar.unit')!.data)
    expect(templar).toContain('<int name="armor">40</int>')
    expect(templar).toContain('<int name="res-poison">40</int>')
    expect(templar).toContain('<int name="res-fire">16</int>')
    const defender = dec.decode(plan.files.find((f) => f.path === 'hw2/actors/undead/rotten/_rotten_skills_defender.inc')!.data)
    expect(defender).toMatch(/DamagePenetration<\/string>\s*<int name="armor">10<\/int>/)
    for (const m of bank.matchAll(/<source res="\.\/([^"]+)"/g)) expect(shipped.has(`hw2/sounds/${m[1]}`), m[1]).toBe(true)
    // no HW2 event is left behind: AE's own, a bank entry, or blanked
    const aeEvents = new Set((await import('../src/main/custom/aeRuntime.generated')).AE_SOUND_EVENTS)
    for (const f of plan.files.filter((x) => /\.(unit|inc|sval|pfb)$/.test(x.path))) {
      for (const m of dec.decode(f.data).matchAll(/event:\/[\w/\-.]+/g)) expect(aeEvents.has(m[0]), `${f.path}: ${m[0]}`).toBe(true)
    }
  }, 300_000)
})
