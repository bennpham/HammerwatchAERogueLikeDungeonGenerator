// Workshop class mods (docs/discovery/class-mods.md): what the app does to a
// mod's files so a scenario can carry it.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compileRawTif, readPackedTif } from '../src/main/custom/layeredTif'
import { packSource } from '../src/main/custom/binSource'
import { AE_ROOT, aeAssetsDir } from './aeInstall'
import { layeredTiff } from './tiff'

describe('class mods: an unpacked .tif sheet compiled for a pack', () => {
  it('keeps size, slots, alpha and each tinted pixel’s slot', () => {
    // 2×1, RGBA + 2 masks: a plain half-transparent white, an opaque pixel tinted by slot 1
    const tif = layeredTiff(2, 1, 6, [254, 254, 254, 128, 0, 0, 231, 231, 231, 255, 0, 255])
    const packed = compileRawTif(tif)!
    const view = new DataView(packed.buffer)
    expect([view.getUint32(0, true), view.getUint32(4, true), view.getUint32(8, true)]).toEqual([2, 1, 2])
    // raw 254 is how an extract writes packed 255; raw 231, packed 205
    expect([...packed.subarray(12)]).toEqual([255, 255, 255, 64, 205, 1, 0, 128 | 127])
    const sheet = readPackedTif(packed)!
    expect([...sheet.slot]).toEqual([-1, 1])
  })

  it('refuses what isn’t an uncompressed TIFF', () => {
    expect(compileRawTif(new TextEncoder().encode('not a tiff'))).toBeNull()
    expect(compileRawTif(layeredTiff(2, 1, 3, [0, 0, 0, 0, 0, 0]))).toBeNull()
  })

  const unpacked = aeAssetsDir()
  it.skipIf(unpacked === null)('rebuilds AE’s own packed player sheets from the unpacked extract', () => {
    const bin = packSource(join(AE_ROOT, 'res', 'assets.bin'), 'HW1R')!
    const sheets: string[] = []
    const walk = (rel: string): void => {
      for (const name of readdirSync(join(unpacked!, rel))) {
        const r = `${rel}/${name}`
        if (statSync(join(unpacked!, r)).isDirectory()) walk(r)
        else if (name.endsWith('.tif')) sheets.push(r)
      }
    }
    walk('players')
    let exact = 0
    for (const path of sheets) {
      const want = bin.read(path)!.data
      const got = compileRawTif(readFileSync(join(unpacked!, path)))!
      expect(got.length, path).toBe(want.length)
      let differ = 0
      for (let i = 0; i < got.length; i++) if (got[i] !== want[i]) differ++
      // an extract loses a little: two packed values can write the same raw one
      expect(differ, path).toBeLessThanOrEqual(4)
      if (differ === 0) exact++
    }
    expect(sheets.length).toBeGreaterThanOrEqual(40)
    expect(exact).toBeGreaterThanOrEqual(sheets.length - 1)
  }, 120_000)
})
