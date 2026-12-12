import { createHash } from 'node:crypto'
import { parseClassNames, parseClasses, parseSkillFile } from '../../../generator/players/parse'
import type { PlayerClass, PlayerSkillFile } from '../../../generator/players/model'
import type { ClassModOrigin, ClassModSnapshot } from '../../../generator/players/mods'
import type { BinSource } from '../binSource'

/**
 * A workshop class mod read into the snapshot the Players tab and the
 * generator work over (generator/players/mods.ts), with the same parsers as
 * AE's own snapshot (scripts/scan-ae-players.ts). No fs: the mod's files come
 * from a BinSource (its `.bin` or folder), AE's from `game`.
 */

/** AE's own files, to read a buff file a mod's skill names and to tell what a mod replaces. */
export interface GameFiles {
  read(path: string): string | null
  has(path: string): boolean
}

/** What a scenario never carries of a mod: its info, test levels and packs. */
export function isBundled(path: string): boolean {
  return path !== 'info.xml' && path !== 'logos.png' && !path.startsWith('levels/') && !path.endsWith('.h1c')
}

/** A file that adds classes: `players/classes*.sval`, other than AE's own `classes.sval`. */
export function isClassFile(path: string): boolean {
  return /^players\/classes[^/]*\.sval$/.test(path) && path !== 'players/classes.sval'
}

export interface ClassModRead {
  snapshot: ClassModSnapshot | null
  /** why it can't be used, or what was left out */
  problems: string[]
}

const text = (source: BinSource, path: string): string | null => {
  const f = source.read(path)
  return f === null ? null : Buffer.from(f.data).toString('utf8')
}

export function snapshotClassMod(
  mod: { id: string; label: string; origin: ClassModOrigin; source: BinSource },
  game: GameFiles
): ClassModRead {
  const problems: string[] = []
  const { source } = mod
  const classes: PlayerClass[] = []
  for (const file of source.list().filter(isClassFile)) {
    const t = text(source, file)
    if (t === null) continue
    const names = parseClassNames(t)
    for (const c of parseClasses(t, { blocks: true })) {
      if (classes.some((x) => x.id === c.id)) {
        problems.push(`it adds the class "${c.id}" twice`)
        continue
      }
      const name = names.get(c.id)
      classes.push({ ...c, file, ...(name === undefined ? {} : { name }) })
    }
  }
  if (classes.length === 0) return { snapshot: null, problems: ['it adds no class'] }

  // the skill files its classes list: the mod's own are read, AE's (the shared
  // speed and combo) are AE's snapshot's already
  const readBuffs = (path: string): string | undefined => text(source, path) ?? game.read(path) ?? undefined
  const skills: PlayerSkillFile[] = []
  for (const c of classes) {
    for (const { path } of c.skills) {
      if (skills.some((s) => s.path === path)) continue
      const t = source.has(path) ? text(source, path) : null
      if (t !== null) {
        const file = parseSkillFile(path, t, readBuffs)
        if (skills.some((s) => s.stem === file.stem)) {
          problems.push(`two of its skill files are named ${file.stem}.sval; only the first can be edited`)
          continue
        }
        skills.push(file)
      } else if (!game.has(path)) {
        problems.push(`its class "${c.id}" lists ${path}, which neither the mod nor the game has`)
      }
    }
  }

  const files: Array<{ path: string; hash: string }> = []
  const replaces: string[] = []
  for (const path of source.list()) {
    if (!isBundled(path)) continue
    const f = source.read(path)
    if (f === null) continue
    files.push({ path, hash: createHash('sha1').update(f.data).digest('hex').slice(0, 16) })
    if (game.has(path)) replaces.push(path)
  }
  return {
    snapshot: { id: mod.id, label: mod.label, origin: mod.origin, classes, skills, files, replaces },
    problems
  }
}
