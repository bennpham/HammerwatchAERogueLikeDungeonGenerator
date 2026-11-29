import { describe, expect, it } from 'vitest'
import {
  MONSTER_FAMILIES,
  MONSTER_TYPES,
  floorPoolEntries,
  floorPoolFamilyEntry,
  monsterTypeById
} from '../src/generator/objects/monsterTypes'
import { MONSTER_THREAT, actorThreat, floorPoolThreat, ratedTierIndexes, threatLabel } from '../src/generator/objects/monsterThreat'
import type { FloorPoolEntry } from '../src/generator/objects/monsterTypes'

const live = MONSTER_TYPES.filter((m) => !m.deprecated)
const label = (e: FloorPoolEntry | undefined) => {
  const r = e && floorPoolThreat(e)
  return r && threatLabel(r)
}
const entry = (key: string) => {
  const id = key.split('#')[0]
  return floorPoolEntries(monsterTypeById(id)).find((e) => e.key === key)
}

describe('monster threat ratings', () => {
  it('rates every creature tier of every offered monster, I to V', () => {
    for (const type of live) {
      const ratings = MONSTER_THREAT[type.id]
      expect(ratings, type.id).toBeDefined()
      expect(ratings.length, type.id).toBe(ratedTierIndexes(type).length)
      for (const r of ratings) expect([1, 2, 3, 4, 5], type.id).toContain(r)
    }
  })

  it('names no monster the roster lacks', () => {
    const ids = new Set(MONSTER_TYPES.map((m) => m.id))
    for (const id of Object.keys(MONSTER_THREAT)) expect(ids.has(id), id).toBe(true)
  })

  it('every picker row has a badge', () => {
    for (const type of live) for (const e of floorPoolEntries(type)) expect(floorPoolThreat(e), e.key).toBeDefined()
    for (const fam of MONSTER_FAMILIES) expect(floorPoolThreat(floorPoolFamilyEntry(fam)!), fam.id).toBeDefined()
  })

  it("keeps the user's anchors: vermin and slimes are I", () => {
    for (const id of ['bat', 'tick', 'maggot', 'shaftlocke_maggot']) expect(actorThreat(monsterTypeById(id), 1), id).toBe(1)
    for (const id of ['slime', 'slime_blood', 'bonus_ghost', 'bonus_demon']) {
      const type = monsterTypeById(id)
      expect(actorThreat(type, type.tiers.length - 1), id).toBe(1)
    }
    for (const id of ['hw2_beetle_green', 'hw2_beetle_black', 'hw2_beetle_frost', 'hw2_bat', 'hw2_tick']) {
      expect(actorThreat(monsterTypeById(id), 0), id).toBe(1)
    }
  })

  it('rates every skeleton at least II', () => {
    for (const type of live.filter((m) => m.source === undefined)) {
      type.tiers.forEach((path, tier) => {
        if (/skeleton/.test(path)) expect(actorThreat(type, tier)!, `${type.id}#${tier}`).toBeGreaterThanOrEqual(2)
      })
    }
  })

  it('rates every mini-boss at least IV', () => {
    for (const type of live.filter((m) => m.group === 'Mini-bosses')) {
      type.tiers.forEach((_, tier) => expect(actorThreat(type, tier)!, type.id).toBeGreaterThanOrEqual(4))
    }
  })

  it('gives a spawner its strongest creature', () => {
    expect(actorThreat(monsterTypeById('bat'), 0)).toBe(2)
    expect(actorThreat(monsterTypeById('skeleton_lich'), 0)).toBe(3)
    expect(actorThreat(monsterTypeById('maggot_cyst'), 0)).toBe(2)
  })

  it('labels rows: a pin its own tier, a roll and a family their range', () => {
    expect(label(entry('bat'))).toBe('I–II')
    expect(label(entry('bat#1'))).toBe('I')
    expect(label(entry('bat#3'))).toBe('II')
    expect(label(entry('maggot_spiky'))).toBe('II')
    expect(label(floorPoolFamilyEntry(MONSTER_FAMILIES.find((f) => f.id === 'flower')!))).toBe('I–III')
    // a roll starts at tier 1, so a 3-tier HW2 type never rolls its first
    expect(label(entry('hw2_tick'))).toBe('I–II')
    expect(label(entry('hw2_rotten_templar'))).toBe('V')
  })
})
