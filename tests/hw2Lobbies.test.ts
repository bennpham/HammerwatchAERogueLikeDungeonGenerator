/**
 * Hammerwatch 2 rooms as lobbies (src/generator/custom/hw2/lobbies.ts). The
 * lobby contract itself (exit, arrival, vendors, payout, ids, assets) runs on
 * them with every other room in tests/lobby.test.ts; this checks what's
 * theirs: HW2's scripting gone, closed by their own colliders, and every HW2
 * file they use carried by the install.
 */
import { describe, expect, it } from 'vitest'
import { customAssetPaths, defaultParameters, generateDungeon } from '../src/generator'
import type { DungeonResult } from '../src/generator'
import { readLevel } from '../src/generator/ae/levelReader'
import { HW2_ROOMS, NO_GROUND, TREE_CLEARANCE, VILLAGE_SCENERY, insideVillage, villageFences } from '../src/generator/custom/hw2/lobbies'
import { CELL, decodeRle, rleLength } from '../src/generator/ae/tiles'
import { LOBBY_TEMPLATES } from '../src/generator/lobby/templates.generated'
import { aeBinSource, hw2CopyPlan } from '../src/main/custom/hw2/copy'
import { AE_ROOT, HAS_AE, aeAssetsDir } from './aeInstall'
import { HAS_HW2, HW2_CONTENT, HW2_ROOT, danglingPaths } from './hw2Install'
import { closureOf, unreached, withDoorsOpen } from './closure'
import { brokenLoads } from './unitLoads'

/** What a cleaned room's scripts may be: the arrival and the stalls the cleanup adds. */
const OWN_SCRIPTS = new Set(['LevelStart', 'UseTrigger', 'ShopArea'])

// Mistdeep, Aventurine and Sild stand on HW2's `ruins entrance_ne.unit`
// asked 2026-12-23: a scenario carries only what its own levels use
describe('a run with Hammerwatch 2 loaded and no HW2 room picked', () => {
  it('carries nothing of HW2, and one that picks a room carries only that room', () => {
    const p = defaultParameters()
    const assets = (): string[] => (generateDungeon(p, 4242, HW2_CONTENT) as DungeonResult).customAssets
    expect(assets()).toEqual([])
    p.lobbies = p.lobbies.map((l) => ({ ...l, preset: 'hw2_petersons_cellar' }))
    const cellar = LOBBY_TEMPLATES.find((t) => t.id === 'hw2_petersons_cellar')!
    expect(assets()).toEqual(customAssetPaths([{ path: 'x.lvl', content: cellar.lvl }]))
  })
})

describe('the HW2 paths a level names', () => {
  it('are read whole when a file name has a space in it', () => {
    const content = '<array name="hw2/doodads/generic/ruins entrance_ne.unit"><string>hw2/tilesets/a.tileset</string></array>'
    expect(customAssetPaths([{ path: 'levels/a.lvl', content }])).toEqual(['hw2/doodads/generic/ruins entrance_ne.unit', 'hw2/tilesets/a.tileset'])
  })
})

describe("Hammer Island's village: the island past the fence", () => {
  const template = LOBBY_TEMPLATES.find((t) => t.id === 'hw2_hammer_village')
  const level = () => readLevel(template!.lvl).level

  // the user saw oaks standing on the palisade (2026-11-30)
  it('keeps every tree clear of the fence', () => {
    const fences = villageFences()
    const onFence = level()
      .units.filter((u) => /^hw2\/doodads\/terrain\/tree_/.test(u.path))
      .filter((u) =>
        fences.some((f) => {
          const along = f.axis === 'h' ? u.x : u.y
          const across = (f.axis === 'h' ? u.y : u.x) - f.at
          return along >= f.from - TREE_CLEARANCE && along <= f.to + TREE_CLEARANCE && Math.abs(across) < TREE_CLEARANCE
        })
      )
    expect(onFence.map((u) => `${u.path} ${u.x},${u.y}`)).toEqual([])
  })

  // ...and black void beyond it: the scenery box has ground everywhere outside the village
  it('has ground on every square of the scenery outside the village', () => {
    const ground = new Set<string>()
    for (const cell of level().tileCells) {
      for (const ds of cell.datasets) {
        if (NO_GROUND.test(ds.tileset.replace(/^hw2\//, ''))) continue
        const side = Math.round(Math.sqrt(rleLength(ds.rle)))
        const size = CELL / side
        decodeRle(ds.rle, side).forEach((on, i) => {
          if (!on) return
          const x = cell.x - CELL / 2 + (i % side) * size
          const y = cell.y - CELL / 2 + Math.trunc(i / side) * size
          for (let yy = Math.floor(y / 32) * 32; yy < y + size; yy += 32) for (let xx = Math.floor(x / 32) * 32; xx < x + size; xx += 32) ground.add(`${xx},${yy}`)
        })
      }
    }
    const bare: string[] = []
    const s = VILLAGE_SCENERY
    for (let y = Math.floor(s.y0 / 32) * 32; y < s.y1; y += 32) {
      for (let x = Math.floor(s.x0 / 32) * 32; x < s.x1; x += 32) if (!insideVillage(x + 16, y + 16) && !ground.has(`${x},${y}`)) bare.push(`${x},${y}`)
    }
    expect(bare).toEqual([])
  })
})

for (const room of HW2_ROOMS) {
  const template = LOBBY_TEMPLATES.find((t) => t.id === room.id)
  const level = () => readLevel(template!.lvl).level

  describe(room.label, () => {
    it('is imported, as Hammerwatch 2 content', () => {
      expect(template, `${room.id}: run scripts/import-hw2-lobbies.ts`).toBeDefined()
      expect(template!.source).toBe('hw2')
      expect(room.id.startsWith('hw2_')).toBe(true)
    })

    it('keeps none of HW2’s scripting, people or pickups', () => {
      const l = level()
      expect(l.scripts.filter((s) => !OWN_SCRIPTS.has(s.cls)).map((s) => s.cls)).toEqual([])
      // a boss arena's set pieces (the Black Tear Altar's bell and lantern stones) are doodads, kept under actors/
      expect(l.units.filter((u) => /^hw2\/(actors\/(?!bosses\/[^/]+\/level\/)|items|special)\//.test(u.path)).map((u) => u.path)).toEqual([])
      // every HW2 path ships under hw2/; what isn't is AE's own (stalls, portal, pickups, light textures)
      expect(l.tileCells.flatMap((c) => c.datasets.map((d) => d.tileset)).filter((t) => !t.startsWith('hw2/'))).toEqual([])
    })

    it.skipIf(!HAS_AE || !HAS_HW2)('is closed by its own colliders, every stall and payout spot in reach', () => {
      const l = level()
      const closure = closureOf(l, room.closedWithin, aeAssetsDir() ?? '')
      expect(closure.leak).toBeNull()
      expect(closure.reachesExit).toBe(true)
      expect(unreached(l, closure)).toEqual([])
      // HW2's doors open for whoever walks into them
      if (room.gated !== true) expect(closureOf(withDoorsOpen(l), room.closedWithin, aeAssetsDir() ?? '').leak).toBeNull()
    }, 120_000)

    it.skipIf(!HAS_AE || !HAS_HW2)('is carried whole by the install: every HW2 file it uses copies', () => {
      const p = defaultParameters()
      p.lobbies = p.lobbies.map((l) => ({ ...l, preset: room.id }))
      const r = generateDungeon(p, 4242, HW2_CONTENT)
      expect(r.ok, r.ok ? '' : r.errors.join('; ')).toBe(true)
      const plan = hw2CopyPlan(HW2_ROOT, AE_ROOT, (r as DungeonResult).customAssets)!
      expect(plan.errors).toEqual([])
      expect(plan.files.length).toBeGreaterThan(0)
      // nothing the game would stop on with "Couldn't find …"
      expect(danglingPaths(plan, AE_ROOT)).toEqual([])
      expect(brokenLoads(plan.files, aeBinSource(AE_ROOT)!)).toEqual([])
      // no HW2 script rides along: one that didn't compile in AE would stop every script of the run
      expect(plan.files.filter((f) => f.path.startsWith('scripts/')).map((f) => f.path)).toEqual([])
    }, 120_000)
  })
}
