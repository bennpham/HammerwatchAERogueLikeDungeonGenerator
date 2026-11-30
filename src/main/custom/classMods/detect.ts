import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'
import { classModId } from '../../../generator/players/mods'
import { binarySvalToText } from '../../h1c/read'
import { folderSource, newestUnpacked, packSource } from '../binSource'
import type { BinSource } from '../binSource'
import { steamLibraryCandidates } from '../../packer'
import { stockSource } from '../../stockAssets'
import { isClassFile } from './snapshot'
import type { GameFiles } from './snapshot'

/**
 * Finding workshop class mods (docs/discovery/class-mods.md) for Load custom.
 *
 * AE loads a resource mod from two places, and so does the app:
 *   - the Steam workshop: `<library>/steamapps/workshop/content/1905530/<item>/<mod>.bin`,
 *     an `HW1R` pack with the mod's `info.xml` in its header;
 *   - `<AE>/mods/<mod>/`, an unpacked folder (AE lists both, so a mod in both
 *     shows twice in the game's modifiers).
 * The user can add other folders too: a mod folder, or a folder of them. A
 * mod is a class mod when it has a `players/classes_<x>.sval`.
 */

/** Hammerwatch Anniversary Edition's Steam app id: its workshop folder's name. */
export const AE_APP_ID = '1905530'

export interface ClassModCandidate {
  /** the `.bin` or folder name, cleaned (classModId) */
  id: string
  origin: 'workshop' | 'folder'
  /** the `.bin` file or the folder */
  location: string
  source: BinSource
  /** from its `info.xml` */
  name?: string
  author?: string
}

/** The workshop folders AE's mods can be in: beside the install first, then every Steam library. */
export function workshopDirs(aePath: string, libraries: readonly string[] = steamLibraryCandidates()): string[] {
  const dirs = [join(aePath, '..', '..', 'workshop', 'content', AE_APP_ID), ...libraries.map((l) => join(l, 'steamapps', 'workshop', 'content', AE_APP_ID))]
  const seen = new Set<string>()
  return dirs.filter((d) => {
    const key = resolve(d).toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** `name` and `author` from an info.xml's text. */
export function parseModInfo(xml: string): { name?: string; author?: string } {
  const get = (key: string): string | undefined => {
    const m = new RegExp(`<string name="${key}">([^<]*)</string>`).exec(xml)
    const v = m?.[1].trim()
    return v === undefined || v === '' ? undefined : v
  }
  const name = get('name')
  const author = get('author')
  return { ...(name === undefined ? {} : { name }), ...(author === undefined ? {} : { author }) }
}

/** The info a workshop `.bin` keeps after its hash (h1c/read.ts readHw1rIndex), as text. */
export function readModBinInfo(file: string): string | null {
  let fd: number | null = null
  try {
    fd = openSync(file, 'r')
    const head = Buffer.alloc(13)
    if (readSync(fd, head, 0, 13, 0) !== 13 || head.toString('latin1', 0, 4) !== 'HW1R') return null
    const length = head.readUInt32LE(9)
    if (length === 0 || length > 1 << 20) return null
    const info = Buffer.alloc(length)
    if (readSync(fd, info, 0, length, 13) !== length) return null
    return binarySvalToText(info)
  } catch {
    return null
  } finally {
    if (fd !== null) closeSync(fd)
  }
}

const listDir = (dir: string): string[] => {
  try {
    return readdirSync(dir)
  } catch {
    return []
  }
}

const isDir = (p: string): boolean => {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

/** A folder that is one mod with classes: `players/classes_<x>.sval` inside. */
export function isClassModFolder(dir: string): boolean {
  return listDir(join(dir, 'players')).some((f) => isClassFile(`players/${f}`))
}

function folderCandidate(dir: string): ClassModCandidate {
  const name = dir.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? dir
  let info = {}
  try {
    info = parseModInfo(readFileSync(join(dir, 'info.xml'), 'utf-8'))
  } catch {
    // no info.xml: named by its folder
  }
  return { id: classModId(name), origin: 'folder', location: dir, source: folderSource(dir), ...info }
}

/** The class mods in a folder: the folder itself, or each mod folder directly in it. */
export function classModFolders(dir: string): ClassModCandidate[] {
  if (isClassModFolder(dir)) return [folderCandidate(dir)]
  return listDir(dir)
    .sort()
    .map((n) => join(dir, n))
    .filter((d) => isDir(d) && isClassModFolder(d))
    .map(folderCandidate)
}

/** Every subscribed workshop mod that adds classes. */
export function workshopClassMods(dirs: readonly string[]): ClassModCandidate[] {
  const out: ClassModCandidate[] = []
  for (const dir of dirs) {
    for (const item of listDir(dir).sort()) {
      for (const f of listDir(join(dir, item)).sort()) {
        if (!f.toLowerCase().endsWith('.bin')) continue
        const file = join(dir, item, f)
        const source = packSource(file, 'HW1R')
        if (source === null || !source.list().some(isClassFile)) continue
        const xml = readModBinInfo(file)
        out.push({ id: classModId(f), origin: 'workshop', location: file, source, ...(xml === null ? {} : parseModInfo(xml)) })
      }
    }
  }
  return out
}

export interface FoundClassMods {
  /** one per id: a folder the user added, else `<AE>/mods`, else the workshop */
  mods: ClassModCandidate[]
  /** copies hidden by one of the same id, with the location that wins */
  shadowed: Array<{ candidate: ClassModCandidate; by: string }>
}

/** Every class mod the app can load, by precedence. */
export function findClassMods(aePath: string, userFolders: readonly string[], libraries?: readonly string[]): FoundClassMods {
  const ordered = [
    ...userFolders.flatMap(classModFolders),
    ...(aePath === '' ? [] : classModFolders(join(aePath, 'mods'))),
    ...(aePath === '' ? [] : workshopClassMods(workshopDirs(aePath, libraries)))
  ]
  const mods: ClassModCandidate[] = []
  const shadowed: FoundClassMods['shadowed'] = []
  for (const c of ordered) {
    const winner = mods.find((m) => m.id === c.id)
    if (winner === undefined) mods.push(c)
    else if (resolve(winner.location).toLowerCase() !== resolve(c.location).toLowerCase()) shadowed.push({ candidate: c, by: winner.location })
  }
  return { mods, shadowed }
}

/** AE's own files for a snapshot: text from assets.bin (stockAssets.ts), existence from its index. */
export function aeGameFiles(aePath: string): GameFiles {
  const text = aePath === '' || !existsSync(aePath) ? null : stockSource(aePath)
  const pack = aePath === '' ? null : packSource(join(aePath, 'res', 'assets.bin'), 'HW1R')
  const extract = pack === null && aePath !== '' ? newestUnpacked(aePath) : null
  const index = pack ?? (extract === null ? null : folderSource(extract))
  return {
    read: (path) => text?.read(path) ?? null,
    has: (path) => index?.has(path) ?? false
  }
}
