import { statSync } from 'fs'
import { join } from 'path'
import type { ClassModSnapshot } from '../../../generator/players/mods'
import type { AppSettings, ClassModClassStatus, ClassModStatus, ClassModsState } from '../../../shared/ipc'
import { aeGameFiles, findClassMods } from './detect'
import type { ClassModCandidate } from './detect'
import { snapshotClassMod } from './snapshot'
import { HW2_CLASS_BASE_IDS, hw2ClassLabel, hw2ClassMod } from '../hw2/classes'
import { hw2BuildGuides } from '../../../generator/custom/hw2/classes/build'
import { modScoped } from '../../../generator/players/mods'
import { hw2Sources } from '../hw2/detect'
import { hw2ClassModId } from '../../../generator/custom/hw2/classes/variants'
import type { ClassModRead, GameFiles } from './snapshot'

/**
 * What Load custom knows of class mods, from the settings: every mod found
 * (detect.ts), each read once into its snapshot (snapshot.ts) and read again
 * only when its files change.
 */

/** A mod's files as they are now: a `.bin`'s size and time, or a folder's files' sizes and times. */
function signature(c: ClassModCandidate): string {
  const stamp = (p: string): string => {
    try {
      const st = statSync(p)
      return `${st.size}:${st.mtimeMs}`
    } catch {
      return '-'
    }
  }
  if (c.origin === 'workshop') return stamp(c.location)
  return c.source
    .list()
    .map((p) => `${p}=${stamp(join(c.location, p))}`)
    .join('|')
}

const reads = new Map<string, { signature: string; read: ClassModRead }>()

/** The mod's snapshot, from the cache while its files are unchanged. */
export function readClassMod(c: ClassModCandidate, game: GameFiles): ClassModRead {
  const sig = signature(c)
  const key = `${c.origin}:${c.location}`
  const cached = reads.get(key)
  if (cached !== undefined && cached.signature === sig) return cached.read
  const read = snapshotClassMod({ id: c.id, label: c.name ?? c.id, origin: c.origin, source: c.source }, game)
  reads.set(key, { signature: sig, read })
  return read
}

/** A mod's name for the dialog: its info.xml name unless that is a localisation key, else its classes'. */
function labelOf(c: ClassModCandidate, snapshot: ClassModSnapshot | null): string {
  if (c.name !== undefined && !c.name.startsWith('.')) return c.name
  const names = snapshot?.classes.map((x) => x.name ?? x.id) ?? []
  return names.length > 0 ? names.join(', ') : c.id
}

/** A mod's classes one by one, each ticked unless the settings untick it. */
function classListOf(modId: string, snapshot: ClassModSnapshot | null, settings: AppSettings): ClassModClassStatus[] {
  return (snapshot?.classes ?? []).map((c) => {
    const id = modScoped(modId, c.id)
    return { id, name: c.name ?? c.id, ...(c.desc === undefined ? {} : { desc: c.desc }), enabled: !settings.disabledClassModClasses.includes(id) }
  })
}

export function classModsState(settings: AppSettings): ClassModsState {
  const found = findClassMods(settings.hammerwatchPath, settings.classModFolders)
  const game = aeGameFiles(settings.hammerwatchPath)
  const mods: ClassModStatus[] = []
  const loaded: ClassModSnapshot[] = []
  for (const c of found.mods) {
    const { snapshot, problems } = readClassMod(c, game)
    const label = labelOf(c, snapshot)
    const enabled = settings.enabledClassMods.includes(c.id)
    mods.push({
      id: c.id,
      label,
      ...(c.author === undefined ? {} : { author: c.author }),
      origin: c.origin,
      location: c.location,
      classes: snapshot?.classes.map((x) => x.name ?? x.id) ?? [],
      classList: classListOf(c.id, snapshot, settings),
      enabled,
      ok: snapshot !== null,
      problems,
      replaces: snapshot?.replaces ?? [],
      shadows: found.shadowed.filter((s) => s.by === c.location).map((s) => s.candidate.location)
    })
    if (enabled && snapshot !== null) loaded.push({ ...snapshot, label })
  }
  // Hammerwatch 2's classes, built from its files, while HW2 is loaded (custom/hw2/classes.ts)
  if (settings.hw2Path !== '' && hw2Sources(settings.hw2Path) !== null) {
    for (const base of HW2_CLASS_BASE_IDS) {
      const { read, build } = hw2ClassMod(base, settings.hw2Path, settings.hammerwatchPath)
      const guides = build === null ? [] : hw2BuildGuides(build)
      const id = hw2ClassModId(base)
      const label = hw2ClassLabel(base)
      const enabled = settings.enabledClassMods.includes(id)
      mods.push({
        id,
        label,
        author: 'Hammerwatch 2',
        origin: 'hw2',
        location: settings.hw2Path,
        classes: read.snapshot?.classes.map((x) => x.name ?? x.id) ?? [],
        // each build with its line and skills (Load custom's builds dialog)
        classList: classListOf(id, read.snapshot, settings).map((c) => {
          const g = guides.find((x) => modScoped(id, x.id) === c.id)
          return g === undefined ? c : { ...c, desc: g.desc, skills: g.skills }
        }),
        enabled,
        ok: read.snapshot !== null,
        problems: read.problems,
        replaces: [],
        shadows: []
      })
      if (enabled && read.snapshot !== null) loaded.push({ ...read.snapshot, label })
    }
  }
  return { mods, folders: settings.classModFolders, loaded }
}

/**
 * The settings with one class of a mod (a Hammerwatch 2 build, by scoped id)
 * ticked or unticked. Its mod follows: ticking a class of an unticked mod ticks
 * the mod with that class alone, and unticking its last class unticks the mod,
 * its classes then all ticked again for next time.
 */
export function withClassTicked(settings: AppSettings, mods: readonly ClassModStatus[], id: string, enabled: boolean): AppSettings {
  const at = id.indexOf('~')
  if (at <= 0) return settings
  const modId = id.slice(0, at)
  const mod = mods.find((m) => m.id === modId)
  if (mod === undefined || !mod.classList.some((c) => c.id === id)) return settings
  const carried = settings.enabledClassMods.includes(modId)
  // an unticked mod shows none of its classes ticked: ticking one carries that one alone
  const disabled =
    enabled && !carried
      ? [...settings.disabledClassModClasses.filter((c) => !c.startsWith(`${modId}~`)), ...mod.classList.map((c) => c.id).filter((c) => c !== id)]
      : settings.disabledClassModClasses.filter((c) => c !== id)
  if (!enabled) disabled.push(id)
  const others = settings.enabledClassMods.filter((m) => m !== modId)
  const left = mod.classList.filter((c) => !disabled.includes(c.id))
  if (left.length === 0) return { ...settings, enabledClassMods: others, disabledClassModClasses: disabled.filter((c) => !c.startsWith(`${modId}~`)) }
  return { ...settings, enabledClassMods: enabled ? [...others, modId] : settings.enabledClassMods, disabledClassModClasses: disabled }
}

/**
 * The settings with the Hammerwatch 2 folder set to `dir`. A usable folder
 * that wasn't loaded already ticks every HW2 class and build, once; after that
 * the ticks are the user's, so unticking them all sticks.
 */
export function withHw2Loaded(settings: AppSettings, dir: string, usable: boolean): AppSettings {
  if (!usable || dir === settings.hw2Path) return { ...settings, hw2Path: dir }
  const hw2Mods = HW2_CLASS_BASE_IDS.map((b) => hw2ClassModId(b))
  return {
    ...settings,
    hw2Path: dir,
    enabledClassMods: [...settings.enabledClassMods.filter((m) => !hw2Mods.includes(m)), ...hw2Mods],
    disabledClassModClasses: settings.disabledClassModClasses.filter((c) => !hw2Mods.includes(c.slice(0, c.indexOf('~'))))
  }
}
