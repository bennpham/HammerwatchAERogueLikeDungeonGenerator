/**
 * Hammerwatch 2 rooms as lobbies (src/generator/custom/hw2/lobbies.ts). The
 * lobby contract itself (exit, arrival, vendors, payout, ids, assets) runs on
 * them with every other room in tests/lobby.test.ts; this checks what's
 * theirs: HW2's scripting gone, closed by their own colliders, and every HW2
 * file they use carried by the install.
 */
import { describe, expect, it } from 'vitest'
import { defaultParameters, generateDungeon } from '../src/generator'
import type { DungeonResult } from '../src/generator'
import { readLevel } from '../src/generator/ae/levelReader'
import { HW2_ROOMS } from '../src/generator/custom/hw2/lobbies'
import { LOBBY_TEMPLATES } from '../src/generator/lobby/templates.generated'
import { hw2CopyPlan } from '../src/main/custom/hw2/copy'
import { AE_ROOT, HAS_AE, aeAssetsDir } from './aeInstall'
import { HAS_HW2, HW2_CONTENT, HW2_ROOT } from './hw2Install'
import { closureOf, unreached } from './closure'

/** What a cleaned room's scripts may be: the arrival and the stalls the cleanup adds. */
const OWN_SCRIPTS = new Set(['LevelStart', 'UseTrigger', 'ShopArea'])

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
      expect(l.units.filter((u) => /^hw2\/(actors|items|special)\//.test(u.path)).map((u) => u.path)).toEqual([])
      // every HW2 path ships under hw2/; what isn't is AE's own (stalls, portal, pickups, light textures)
      expect(l.tileCells.flatMap((c) => c.datasets.map((d) => d.tileset)).filter((t) => !t.startsWith('hw2/'))).toEqual([])
    })

    it.skipIf(!HAS_AE || !HAS_HW2)('is closed by its own colliders, every stall and payout spot in reach', () => {
      const l = level()
      const closure = closureOf(l, room.closedWithin, aeAssetsDir() ?? '')
      expect(closure.leak).toBeNull()
      expect(closure.reachesExit).toBe(true)
      expect(unreached(l, closure)).toEqual([])
    }, 120_000)

    it.skipIf(!HAS_AE || !HAS_HW2)('is carried whole by the install: every HW2 file it uses copies', () => {
      const p = defaultParameters()
      p.lobbies = p.lobbies.map((l) => ({ ...l, preset: room.id }))
      const r = generateDungeon(p, 4242, HW2_CONTENT)
      expect(r.ok, r.ok ? '' : r.errors.join('; ')).toBe(true)
      const plan = hw2CopyPlan(HW2_ROOT, AE_ROOT, (r as DungeonResult).customAssets)!
      expect(plan.errors).toEqual([])
      expect(plan.files.length).toBeGreaterThan(0)
      // no HW2 script rides along: one that didn't compile in AE would stop every script of the run
      expect(plan.files.filter((f) => f.path.startsWith('scripts/')).map((f) => f.path)).toEqual([])
    }, 120_000)
  })
}
