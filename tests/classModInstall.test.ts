// Installing a campaign that carries workshop class mods
// (src/main/custom/classMods/files.ts, packer.ts): the mods' files go into the
// scenario, unpacked sheets compiled, and the Players tab's patches land on the
// mods' own files. Made-up mods in temporary folders; the real Dragonslayer
// only where this machine has it.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import type { GeneratedFile } from '../src/generator'
import { PLAYER_STOCK, buildPlayerData, classModVersion, playerOverrides, statKey } from '../src/generator/players'
import { classModFiles, withClassModFiles } from '../src/main/custom/classMods/files'
import { aeGameFiles, findClassMods } from '../src/main/custom/classMods/detect'
import { readClassMod } from '../src/main/custom/classMods/state'
import { readPackedTif } from '../src/main/custom/layeredTif'
import { assetOverrideFiles, installScenario } from '../src/main/packer'
import type { PackFile } from '../src/main/h1c/write'
import { AE_ROOT, HAS_AE } from './aeInstall'
import { MELEE_SPEED, classesFile } from './classModFixtures'
import { layeredTiff } from './tiff'

const root = mkdtempSync(join(tmpdir(), 'hwae-classmod-install-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

function write(dir: string, files: Record<string, string | Uint8Array>): void {
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true })
    writeFileSync(join(dir, p), t)
  }
}

// an AE folder with no game files, and an unpacked mod the user added
const ae = join(root, 'ae')
mkdirSync(join(ae, 'scenarios'), { recursive: true })
const mods = join(root, 'mods')
const SHEET = layeredTiff(2, 1, 6, [254, 254, 254, 255, 0, 0, 231, 231, 231, 255, 0, 255])
write(join(mods, 'knight'), {
  'info.xml': '<dict><string name="name">New Class: Knight</string></dict>',
  'players/classes_knight.sval': classesFile('knight', 'Knight', ['players/knight/skills/kn_bolt.sval', MELEE_SPEED]),
  'players/knight/skills/kn_bolt.sval': '<dict>\n\t<string name="id">kn_bolt</string>\n\t<int name="cost">800</int>\n</dict>',
  'players/knight/idle.tif': SHEET,
  'levels/testfloor.lvl': '<dict/>'
})

const knight = () => findClassMods(ae, [mods], []).mods.find((m) => m.id === 'knight')!
const version = () => classModVersion(readClassMod(knight(), aeGameFiles(ae)).snapshot!)

describe('class mods: the files a scenario carries', () => {
  it('carries the mod but its info and test levels, an unpacked sheet compiled', () => {
    const out = classModFiles([{ id: 'knight', version: version() }], ae, [mods], 'install')
    expect(out.error).toBeUndefined()
    expect(out.files.map((f) => f.path).sort()).toEqual([
      'players/classes_knight.sval',
      'players/knight/idle.tif',
      'players/knight/skills/kn_bolt.sval'
    ])
    const sheet = out.files.find((f) => f.path.endsWith('.tif'))!
    expect(sheet.packFlag).toBe(3)
    expect(readPackedTif(Buffer.from(sheet.content, 'base64'))!.slot[1]).toBe(1)
    expect(out.note).toContain('Carries the class mod "knight"')
    expect(out.note).toContain('1 sprite sheet(s) compiled')
    expect(out.read('players/classes_knight.sval')).toContain('<int name="base-health">100</int>')
  })

  it('exports an unpacked sheet as it is', () => {
    const out = classModFiles([{ id: 'knight', version: version() }], ae, [mods], 'export')
    expect(out.files.find((f) => f.path.endsWith('.tif'))!.packFlag).toBeUndefined()
  })

  it('says when the mod changed since generation, and refuses one it can’t find', () => {
    expect(classModFiles([{ id: 'knight', version: '00000000' }], ae, [mods], 'install').note).toContain('changed since this campaign was generated')
    expect(classModFiles([{ id: 'ghost', version: '1' }], ae, [mods], 'install').error).toContain('"ghost"')
    expect(classModFiles([], ae, [mods], 'install')).toEqual({ files: [], note: '', read: expect.any(Function) })
  })

  it('lets the campaign’s own file win over a mod’s at the same path', () => {
    const mod: GeneratedFile = { path: 'gui/x.png', content: 'mod' }
    const own: GeneratedFile = { path: 'gui/x.png', content: 'own' }
    const merged = withClassModFiles([mod, { path: 'gui/y.png', content: 'y' }], [own])
    expect(merged.files).toEqual([{ path: 'gui/y.png', content: 'y' }, own])
    expect(merged.note).toContain('gui/x.png')
    expect(withClassModFiles([mod], []).note).toBe('')
  })
})

describe('class mods: patched and installed', () => {
  const snapshot = readClassMod(knight(), aeGameFiles(ae)).snapshot!
  const data = buildPlayerData(PLAYER_STOCK, [snapshot])
  const overrides = playerOverrides({ [statKey('knight~knight', 'base-health')]: 150 }, data)
  const carried = classModFiles([{ id: 'knight', version: classModVersion(snapshot) }], ae, [mods], 'install')

  it('patches the mod’s own classes file', () => {
    const patched = assetOverrideFiles(ae, overrides, carried.read)
    const classes = patched.files.find((f) => f.path === 'players/classes_knight.sval')
    expect(classes?.content).toContain('<int name="base-health">150</int>')
    // the AE folder here has no game files: only the power shop fix is missing
    expect(patched.notes.join(' ')).toContain('power shop')
    expect(patched.notes.join(' ')).not.toContain('player settings')
  })

  it('packs the mod’s files and the patched copy into the scenario', async () => {
    let packed: PackFile[] = []
    const files = withClassModFiles(carried.files, [{ path: 'info.xml', content: '<dict/>' }])
    const result = await installScenario(ae, 'dungeon_1', files.files, false, overrides, undefined, (_id, f) => {
      packed = f
      return new Uint8Array([1])
    }, carried.read)
    expect(result.ok).toBe(true)
    const byPath = new Map(packed.map((f) => [f.path, f]))
    expect(new TextDecoder().decode(byPath.get('players/classes_knight.sval')!.data)).toContain('<int name="base-health">150</int>')
    expect(byPath.get('players/knight/idle.tif')!.flag).toBe(3)
    expect(byPath.has('info.xml')).toBe(true)
  })
})

const DRAGONSLAYER = HAS_AE ? findClassMods(AE_ROOT, [], undefined).mods.find((m) => m.id === 'class-dragonslayer' && m.origin === 'workshop') : undefined

describe.skipIf(DRAGONSLAYER === undefined)('class mods: the subscribed Dragonslayer', () => {
  it('carries its pack as compiled and takes the Players tab’s health from AE’s install', () => {
    const snapshot = readClassMod(DRAGONSLAYER!, aeGameFiles(AE_ROOT)).snapshot!
    const data = buildPlayerData(PLAYER_STOCK, [snapshot])
    const out = classModFiles([{ id: 'class-dragonslayer', version: classModVersion(snapshot) }], AE_ROOT, [], 'install')
    expect(out.error).toBeUndefined()
    expect(out.files.find((f) => f.path === 'players/dragonslayer/attack.tif')?.packFlag).toBe(3)
    const overrides = playerOverrides({ [statKey('class-dragonslayer~dragonslayer', 'base-health')]: 150 }, data)
    const patched = assetOverrideFiles(AE_ROOT, overrides, out.read)
    expect(patched.files.find((f) => f.path === 'players/classes_dragonslayer.sval')?.content).toContain('<int name="base-health">150</int>')
    expect(patched.notes).toEqual([])
  })
})
