// Finding and reading workshop class mods (src/main/custom/classMods): the
// workshop `.bin` packs and unpacked folders, and each mod read into its
// snapshot. Made-up mods in memory and in temporary folders; the real
// subscribed mods only where this machine has them.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { PLAYER_STOCK, buildPlayerData } from '../src/generator/players'
import type { BinSource } from '../src/main/custom/binSource'
import {
  AE_APP_ID,
  aeGameFiles,
  classModFolders,
  findClassMods,
  parseModInfo,
  readModBinInfo,
  workshopDirs
} from '../src/main/custom/classMods/detect'
import { isBundled, snapshotClassMod } from '../src/main/custom/classMods/snapshot'
import type { GameFiles } from '../src/main/custom/classMods/snapshot'
import { AE_ROOT, HAS_AE } from './aeInstall'
import { MELEE_SPEED, classesFile } from './classModFixtures'

const SKILL = (id: string): string => `<dict>
	<string name="name">${id}</string>
	<string name="id">${id}</string>
	<int name="cost">800</int>
	<dict name="skill">
		<dict name="binds">
			<int name="proj-damage">20</int>
		</dict>
	</dict>
</dict>`

const GORE = 'scripts/Behaviors/GoreSpawner.as'

/** A made-up class mod's files, by path. */
function modFiles(classId: string): Record<string, string> {
  const own = [`players/${classId}/skills/${classId}_bolt.sval`, `players/${classId}/skills/${classId}_nova.sval`]
  return {
    'info.xml': `<dict>\n\t<string name="name">New Class: ${classId}</string>\n\t<string name="author">Someone</string>\n</dict>`,
    [`players/classes_${classId}.sval`]: classesFile(classId, classId.toUpperCase(), [...own, MELEE_SPEED]),
    // an empty classes file, like Sam's leftover classest.sval
    'players/classest.sval': '<loader order="1">PlayerClass::LoadMultiple</loader>\n<array>\n</array>',
    [own[0]]: SKILL(`${classId}_bolt`),
    [own[1]]: SKILL(`${classId}_nova`),
    [GORE]: '// the mod replaces one of AE’s scripts',
    'levels/testfloor.lvl': '<dict></dict>'
  }
}

function memorySource(files: Record<string, string>): BinSource {
  const bytes = (t: string) => new TextEncoder().encode(t)
  return {
    kind: 'unpacked',
    label: 'memory',
    has: (p) => p in files,
    read: (p) => (p in files ? { flag: 1, data: bytes(files[p]) } : null),
    list: () => Object.keys(files).sort()
  }
}

const GAME: GameFiles = { read: () => null, has: (p) => p === MELEE_SPEED || p === GORE }

describe('class mods: where they are', () => {
  it('looks in the workshop beside the install, then in every Steam library, once each', () => {
    const ae = join('D:', 'Steam', 'steamapps', 'common', 'Hammerwatch Anniversary Edition')
    const dirs = workshopDirs(ae, [join('D:', 'Steam'), join('E:', 'Lib')])
    expect(dirs).toEqual([
      join('D:', 'Steam', 'steamapps', 'workshop', 'content', AE_APP_ID),
      join('E:', 'Lib', 'steamapps', 'workshop', 'content', AE_APP_ID)
    ])
  })

  it('reads a mod’s name and author from its info.xml', () => {
    expect(parseModInfo('<dict><string name="name">New Class: Druid</string><string name="author">Solais</string></dict>')).toEqual({
      name: 'New Class: Druid',
      author: 'Solais'
    })
    expect(parseModInfo('<dict></dict>')).toEqual({})
  })
})

describe('class mods: a mod read into its snapshot', () => {
  const read = snapshotClassMod({ id: 'knight', label: 'Knight', origin: 'folder', source: memorySource(modFiles('knight')) }, GAME)

  it('takes its classes, with their file and name, and its own skill files', () => {
    const s = read.snapshot!
    expect(s.classes.map((c) => [c.id, c.file, c.name])).toEqual([['knight', 'players/classes_knight.sval', 'KNIGHT']])
    // AE's melee speed is AE's, not the mod's
    expect(s.skills.map((f) => f.path)).toEqual(['players/knight/skills/knight_bolt.sval', 'players/knight/skills/knight_nova.sval'])
    expect(read.problems).toEqual([])
  })

  it('carries every file but its info and test levels, and names what replaces AE’s own', () => {
    const s = read.snapshot!
    expect(s.files.map((f) => f.path)).not.toContain('info.xml')
    expect(s.files.some((f) => f.path.startsWith('levels/'))).toBe(false)
    expect(s.files.map((f) => f.path)).toContain('players/classes_knight.sval')
    expect(s.files.every((f) => /^[0-9a-f]{16}$/.test(f.hash))).toBe(true)
    expect(s.replaces).toEqual([GORE])
    expect(isBundled('logos.png')).toBe(false)
  })

  it('says what is missing, and refuses a mod with no class', () => {
    const files = modFiles('knight')
    delete files['players/knight/skills/knight_nova.sval']
    const missing = snapshotClassMod({ id: 'knight', label: 'K', origin: 'folder', source: memorySource(files) }, GAME)
    expect(missing.snapshot).not.toBeNull()
    expect(missing.problems).toEqual([expect.stringContaining('knight_nova.sval, which neither the mod nor the game has')])
    const none = snapshotClassMod({ id: 'x', label: 'X', origin: 'folder', source: memorySource({ 'info.xml': '<dict/>' }) }, GAME)
    expect(none).toEqual({ snapshot: null, problems: ['it adds no class'] })
  })
})

describe('class mods: found on disk', () => {
  const root = mkdtempSync(join(tmpdir(), 'hwae-classmods-'))
  afterAll(() => rmSync(root, { recursive: true, force: true }))
  const write = (dir: string, files: Record<string, string>) => {
    for (const [p, t] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, p)), { recursive: true })
      writeFileSync(join(dir, p), t)
    }
  }
  const ae = join(root, 'lib', 'steamapps', 'common', 'Hammerwatch Anniversary Edition')
  write(join(ae, 'mods', 'knight'), modFiles('knight'))
  write(join(ae, 'mods', 'not-a-class'), { 'info.xml': '<dict/>', 'gui/thing.png': 'x' })
  const user = join(root, 'mine')
  write(join(user, 'knight'), modFiles('knight'))
  write(join(user, 'rogue'), modFiles('rogue'))

  // a workshop pack: HW1R, version, hash, its info (binary SVAL), then its files
  const u32 = (n: number): number[] => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, n >>> 24]
  const str = (s: string): number[] => [...new TextEncoder().encode(s)]
  const info = [0x02, ...u32(2), ...str('name'), 0, 0x06, ...str('New Class: Mage'), 0, ...str('author'), 0, 0x06, ...str('Someone'), 0]
  const packed = Object.entries(modFiles('mage')).filter(([p]) => p !== 'info.xml')
  const bin = Uint8Array.from([
    ...str('HW1R'), 3, ...u32(7), ...u32(info.length), ...info, ...u32(packed.length),
    ...packed.flatMap(([p, t]) => [...u32(p.length), ...str(p), 1, ...u32(str(t).length), ...u32(0), ...str(t)])
  ])
  const binFile = join(root, 'lib', 'steamapps', 'workshop', 'content', AE_APP_ID, '123', 'mage.bin')
  mkdirSync(dirname(binFile), { recursive: true })
  writeFileSync(binFile, bin)

  it('finds a mod folder, or the mod folders in a folder, and skips mods with no class', () => {
    expect(classModFolders(join(user, 'rogue')).map((c) => c.id)).toEqual(['rogue'])
    expect(classModFolders(join(ae, 'mods')).map((c) => [c.id, c.name, c.author])).toEqual([['knight', 'New Class: knight', 'Someone']])
  })

  it('reads a workshop pack’s info and files', () => {
    expect(parseModInfo(readModBinInfo(binFile)!)).toEqual({ name: 'New Class: Mage', author: 'Someone' })
    const found = findClassMods(ae, [], [])
    const mage = found.mods.find((m) => m.id === 'mage')!
    expect(mage.origin).toBe('workshop')
    expect(snapshotClassMod({ ...mage, label: 'Mage' }, GAME).snapshot?.classes.map((c) => c.id)).toEqual(['mage'])
  })

  it('prefers a folder the user added, then <AE>/mods, then the workshop', () => {
    const found = findClassMods(ae, [user], [])
    expect(found.mods.map((m) => [m.id, m.origin])).toEqual([
      ['knight', 'folder'],
      ['rogue', 'folder'],
      ['mage', 'workshop']
    ])
    expect(found.mods[0].location).toBe(join(user, 'knight'))
    expect(found.shadowed).toEqual([{ candidate: expect.objectContaining({ location: join(ae, 'mods', 'knight') }), by: join(user, 'knight') }])
  })
})

const WORKSHOP_MODS = HAS_AE ? findClassMods(AE_ROOT, [], undefined).mods.filter((m) => m.origin === 'workshop') : []
const has = (id: string) => WORKSHOP_MODS.some((m) => m.id === id)

describe.skipIf(!(has('class-dragonslayer') && has('sam')))('class mods: the subscribed workshop mods', () => {
  const game = aeGameFiles(AE_ROOT)
  const read = (id: string) => snapshotClassMod({ ...WORKSHOP_MODS.find((m) => m.id === id)!, label: id }, game)

  it('read cleanly, Dragonslayer’s class from its own file', () => {
    const ds = read('class-dragonslayer')
    expect(ds.problems).toEqual([])
    expect(ds.snapshot!.classes.map((c) => [c.id, c.file, c.name])).toEqual([['dragonslayer', 'players/classes_dragonslayer.sval', 'Dragonslayer']])
    expect(ds.snapshot!.replaces).toEqual([])
  })

  it('know Sam replaces two of AE’s scripts', () => {
    const sam = read('sam').snapshot!
    expect(sam.replaces).toEqual(expect.arrayContaining(['scripts/Behaviors/Actors/Skills/PlayerSkill.as', 'scripts/Behaviors/GoreSpawner.as']))
  })

  it('keep Sam’s and Dragonslayer’s dra_misc_armor apart', () => {
    const data = buildPlayerData(PLAYER_STOCK, [read('class-dragonslayer').snapshot!, read('sam').snapshot!])
    expect(data.chainByKey.get('class-dragonslayer~dra_misc_armor')?.file.path).toBe('players/dragonslayer/skills/dra_misc_armor.sval')
    expect(data.chainByKey.get('sam~dra_misc_armor')?.file.path).toBe('players/sam/skills/dra_misc_armor.sval')
  })
})
