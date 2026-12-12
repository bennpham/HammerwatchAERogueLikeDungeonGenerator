import type { GeneratedFile } from '../../../generator'
import { classModVersion } from '../../../generator/players/mods'
import { compileRawTif } from '../layeredTif'
import { aeGameFiles, findClassMods } from './detect'
import { isBundled } from './snapshot'
import { readClassMod } from './state'
import { hw2ClassBaseOf } from '../hw2/classes'

/**
 * The workshop class mods a campaign carries (`result.classMods`), as scenario
 * files: every file of each mod but its info and test levels, read from the
 * user's own copy (docs/discovery/class-mods.md). A scenario that carries a
 * mod offers its classes with no mod enabled, and its copy wins over an
 * enabled one [VERIFIED 2026-11-30].
 *
 * A workshop `.bin` holds textures compiled (flag 3), packed as they are. An
 * unpacked folder's `.tif` sheets are compiled here (compileRawTif): AE draws
 * a raw one in a scenario as nothing. A folder or zip export can't use
 * compiled textures, so it leaves them out and says so.
 */
export interface ClassModFiles {
  files: GeneratedFile[]
  /** appended to the action's message; '' when there's nothing to say */
  note: string
  /** set when the action can't go ahead */
  error?: string
  /** a carried mod's own copy of a text file, for the Players tab's patches (packer.ts assetOverrideFiles) */
  read: (path: string) => string | null
}

const NONE: ClassModFiles = { files: [], note: '', read: () => null }

export function classModFiles(
  carriedAll: ReadonlyArray<{ id: string; version: string }>,
  aePath: string,
  userFolders: readonly string[],
  use: 'install' | 'export'
): ClassModFiles {
  // Hammerwatch 2's classes ride the HW2 copy instead (hw2/classes.ts hw2ClassCopy)
  const carried = carriedAll.filter((c) => hw2ClassBaseOf(c.id) === null)
  if (carried.length === 0) return NONE
  const found = findClassMods(aePath, userFolders)
  const missing = carried.filter((c) => !found.mods.some((m) => m.id === c.id)).map((c) => c.id)
  if (missing.length > 0) {
    return {
      ...NONE,
      error: `This campaign carries the class mod${missing.length === 1 ? '' : 's'} ${missing.map((m) => `"${m}"`).join(', ')}, which Load custom can no longer find. Load ${missing.length === 1 ? 'it' : 'them'} again, or generate again without.`
    }
  }
  const game = aeGameFiles(aePath)
  const byPath = new Map<string, GeneratedFile>()
  const texts = new Map<string, () => string | null>()
  const changed: string[] = []
  let left = 0
  let compiled = 0
  for (const c of carried) {
    const mod = found.mods.find((m) => m.id === c.id)!
    const snapshot = readClassMod(mod, game).snapshot
    if (snapshot === null || classModVersion(snapshot) !== c.version) changed.push(c.id)
    for (const path of mod.source.list()) {
      if (!isBundled(path) || byPath.has(path)) continue
      const f = mod.source.read(path)
      if (f === null) continue
      let data = f.data
      let flag = f.flag
      if (flag === 1 && path.toLowerCase().endsWith('.tif') && use === 'install') {
        const packed = compileRawTif(f.data)
        if (packed !== null) {
          data = packed
          flag = 3
          compiled++
        }
      }
      if (flag === 1) texts.set(path, () => Buffer.from(f.data).toString('utf8'))
      if (flag === 3 && use === 'export') {
        left++
        continue
      }
      const file: GeneratedFile = { path, content: Buffer.from(data).toString('base64'), encoding: 'base64' }
      if (flag === 3) file.packFlag = 3
      byPath.set(path, file)
    }
  }
  const names = carried.map((c) => `"${c.id}"`).join(', ')
  const notes = [` Carries the class mod${carried.length === 1 ? '' : 's'} ${names} (${byPath.size} file${byPath.size === 1 ? '' : 's'}${compiled > 0 ? `, ${compiled} sprite sheet(s) compiled from an unpacked folder` : ''}).`]
  if (changed.length > 0) {
    notes.push(
      ` The class mod${changed.length === 1 ? '' : 's'} ${changed.map((m) => `"${m}"`).join(', ')} changed since this campaign was generated; generate again if its player settings look off.`
    )
  }
  if (left > 0) {
    notes.push(` Left out ${left} class mod texture(s): the mod holds them compiled, which only an install can use. Install instead.`)
  }
  return { files: [...byPath.values()], note: notes.join(''), read: (path) => texts.get(path)?.() ?? null }
}

/**
 * A scenario's files with the class mods' underneath: a file the campaign
 * writes itself (generated, or another source's copy) wins over a mod's at
 * the same path, and the note says so.
 */
export function withClassModFiles(modFiles: readonly GeneratedFile[], files: readonly GeneratedFile[]): { files: GeneratedFile[]; note: string } {
  const own = new Set(files.map((f) => f.path))
  const lost = modFiles.filter((f) => own.has(f.path)).map((f) => f.path)
  return {
    files: [...modFiles.filter((f) => !own.has(f.path)), ...files],
    note:
      lost.length === 0
        ? ''
        : ` ${lost.length} class mod file(s) were left out because the campaign writes its own (${lost.slice(0, 2).join(', ')}${lost.length > 2 ? ', …' : ''}).`
  }
}
