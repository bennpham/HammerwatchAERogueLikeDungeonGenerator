import { existsSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { buildHw2ClassMod, HW2_PREFIX, parseLang } from '../../../generator/custom/hw2/classes/build'
import type { Hw2ClassModBuild, Hw2ClassSources } from '../../../generator/custom/hw2/classes/build'
import { HW2_CLASS_BASES, hw2ClassModId } from '../../../generator/custom/hw2/classes/variants'
import type { Hw2ClassId } from '../../../generator/custom/hw2/classes/variants'
import { classModVersion } from '../../../generator/players/mods'
import type { BinFile, BinSource } from '../binSource'
import { aeGameFiles } from '../classMods/detect'
import { snapshotClassMod } from '../classMods/snapshot'
import type { ClassModRead } from '../classMods/snapshot'
import { hw2Sources } from './detect'

/**
 * Hammerwatch 2's player classes as class mods (docs/plans/hw2-classes.md):
 * one per HW2 class (`hw2-wizard`), its classes the build variants. Nothing is
 * on disk: each is built from the user's HW2 by the generator's translator
 * (generator/custom/hw2/classes/) and read like a workshop mod, so the Players
 * tab and the generator see the same snapshot.
 *
 * An install doesn't carry these through classMods/files.ts: their roots join
 * the one HW2 copy (files.ts `customFiles`), which carries what they use under
 * `hw2/`, with the bosses' and monsters' scripts in one `Hw2Compat.as`.
 */

/** Bumped when the translation changes, so cached builds and carried versions renew. */
export const HW2_CLASS_TRANSLATION = '11'

export const HW2_CLASS_BASE_IDS = Object.keys(HW2_CLASS_BASES) as Hw2ClassId[]

/** `hw2-wizard` → `wizard`; null for any other class mod. */
export function hw2ClassBaseOf(modId: string): Hw2ClassId | null {
  return HW2_CLASS_BASE_IDS.find((b) => hw2ClassModId(b) === modId) ?? null
}

/** HW2's English skill text: `res/language/english/skills.lang`, beside its assets. */
function hw2Lang(hw2Path: string): Map<string, string> {
  const file = join(hw2Path, 'res', 'language', 'english', 'skills.lang')
  return existsSync(file) ? parseLang(readFileSync(file, 'utf8')) : new Map()
}

/** The texts the translator reads, from the user's HW2 and AE; null without either. */
export function hw2ClassSources(hw2Path: string, aePath: string): Hw2ClassSources | null {
  const hw2 = hw2Path === '' ? null : hw2Sources(hw2Path)
  if (hw2 === null) return null
  const ae = aeGameFiles(aePath)
  const aeClasses = ae.read('players/classes.sval')
  const aeColors = ae.read('players/colors.sval')
  if (aeClasses === null || aeColors === null) return null
  const dec = new TextDecoder('utf-8', { ignoreBOM: false })
  return {
    read: (path) => {
      const f = hw2.primary.read(path)
      return f === null ? null : dec.decode(f.data)
    },
    lang: hw2Lang(hw2Path),
    aeClasses,
    aeColors,
    aeRead: (path) => ae.read(path)
  }
}

/** What a build reads, as it is now: HW2's pack (or extract) and AE's, by size and time. */
function signature(hw2Path: string, aePath: string): string {
  const stamp = (p: string): string => {
    try {
      const st = statSync(p)
      return `${st.size}:${st.mtimeMs}`
    } catch {
      return '-'
    }
  }
  return [
    HW2_CLASS_TRANSLATION,
    hw2Path,
    stamp(join(hw2Path, 'res', 'assets.bin')),
    stamp(join(hw2Path, 'res', 'language', 'english', 'skills.lang')),
    aePath,
    stamp(join(aePath, 'res', 'assets.bin'))
  ].join('|')
}

interface Built {
  signature: string
  build: Hw2ClassModBuild | null
  read: ClassModRead
}

const cache = new Map<Hw2ClassId, Built>()

/** A map of text files as a BinSource, for the class-mod reader. */
function textSource(label: string, files: ReadonlyMap<string, string>): BinSource {
  const enc = new TextEncoder()
  const sorted = [...files.keys()].sort()
  return {
    kind: 'unpacked',
    label,
    has: (p) => files.has(p),
    read: (p): BinFile | null => {
      const t = files.get(p)
      return t === undefined ? null : { flag: 1, data: enc.encode(t) }
    },
    list: () => sorted
  }
}

/** The files a build's snapshot reads: its translated skills and units under `hw2/`, and its class and colour files. */
function snapshotFiles(build: Hw2ClassModBuild): Map<string, string> {
  const files = new Map<string, string>()
  for (const [p, t] of build.overlay) files.set(HW2_PREFIX + p, t)
  for (const f of build.files) files.set(f.path, f.text)
  return files
}

export function hw2ClassLabel(base: Hw2ClassId): string {
  return `Hammerwatch 2: ${HW2_CLASS_BASES[base].label}`
}

/** One HW2 class mod, built and read; from the cache while HW2 and AE are unchanged. */
export function hw2ClassMod(base: Hw2ClassId, hw2Path: string, aePath: string): Built {
  const sig = signature(hw2Path, aePath)
  const cached = cache.get(base)
  if (cached !== undefined && cached.signature === sig) return cached
  let built: Built
  const sources = hw2ClassSources(hw2Path, aePath)
  if (sources === null) {
    built = { signature: sig, build: null, read: { snapshot: null, problems: ['it needs Hammerwatch 2 loaded and the AE folder set'] } }
  } else {
    try {
      const build = buildHw2ClassMod(base, sources)
      const read = snapshotClassMod(
        { id: build.modId, label: hw2ClassLabel(base), origin: 'hw2', source: textSource(`Hammerwatch 2 ${base}`, snapshotFiles(build)) },
        aeGameFiles(aePath)
      )
      built = { signature: sig, build, read }
    } catch (e) {
      built = { signature: sig, build: null, read: { snapshot: null, problems: [`it couldn't be read from Hammerwatch 2: ${(e as Error).message}`] } }
    }
  }
  cache.set(base, built)
  return built
}

/** What the HW2 copy adds for the HW2 class mods a campaign carries. */
export interface Hw2ClassCopy {
  roots: string[]
  overlay: Map<string, string>
  /** the class and colour files, at AE's paths */
  files: Array<{ path: string; text: string }>
  /** the mods whose build changed since generation */
  changed: string[]
}

/**
 * The carried HW2 class mods (`result.classMods` entries named `hw2-<class>`),
 * as roots and translated files for the HW2 copy, or why they can't be.
 */
export function hw2ClassCopy(carried: ReadonlyArray<{ id: string; version: string }>, hw2Path: string, aePath: string): Hw2ClassCopy | { error: string } {
  const out: Hw2ClassCopy = { roots: [], overlay: new Map(), files: [], changed: [] }
  for (const c of carried) {
    const base = hw2ClassBaseOf(c.id)
    if (base === null) continue
    const m = hw2ClassMod(base, hw2Path, aePath)
    if (m.build === null || m.read.snapshot === null) {
      return { error: `This campaign carries ${hw2ClassLabel(base)}, which needs Hammerwatch 2 loaded with Load custom.` }
    }
    if (classModVersion(m.read.snapshot) !== c.version) out.changed.push(c.id)
    out.roots.push(...m.build.roots)
    for (const [p, t] of m.build.overlay) out.overlay.set(p, t)
    // every mod ships the same aiming effects (build.ts AE_TARGET_EFFECTS): once is enough
    for (const f of m.build.files) if (!out.files.some((x) => x.path === f.path)) out.files.push(f)
  }
  out.roots = [...new Set(out.roots)]
  return out
}
