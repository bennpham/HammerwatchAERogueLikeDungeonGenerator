import { join } from 'path'
import { ASSETS_MAGIC } from '../../h1c/read'
import { folderSource, newestUnpacked, packSource } from '../binSource'
import type { BinSource } from '../binSource'
import { planCopy } from '../copyPlan'
import type { CopyPlan, CopySource } from '../copyPlan'
import { AE_SCRIPT_CLASSES, AE_SOUND_EVENTS } from '../aeRuntime.generated'
import { indexScripts, scriptBase, svoRegistrations } from '../scriptPlan'
import type { ScriptBase, ScriptIndex, ScriptPatch, SvoSpec } from '../scriptPlan'
import { HW2_SCRIPT_PATCHES } from './scriptPatches'
import { HW2_FILE_PATCHES } from './filePatches'
import { hw2Sources } from './detect'
import { hw2SoundSource } from './sounds'

const AE_CLASSES: ReadonlySet<string> = new Set(AE_SCRIPT_CLASSES)
const AE_EVENTS: ReadonlySet<string> = new Set(AE_SOUND_EVENTS)

/**
 * What HW2's monsters' armor and resistances are divided by (copyPlan.ts
 * scaleDefences). HW2 armors its late monsters for HW2's damage (Templars 200,
 * Defenders and Footmen 120, the Rotten's poison and ice 200), and AE's players
 * hit for 8–40 a hit (the HW2 builds too): ÷5 leaves a Templar taking 71% of a
 * hit, not 33%, and still tougher than AE's monsters, which have none. The
 * user's choice, 2026-12-16.
 */
export const HW2_DEFENCE_DIVISOR = 5

/** AE's own files: its pack, else its extract; null when neither is readable. */
export function aeBinSource(aePath: string): BinSource | null {
  if (aePath === '') return null
  const pack = packSource(join(aePath, 'res', 'assets.bin'), ASSETS_MAGIC)
  if (pack !== null) return pack
  const extract = newestUnpacked(aePath)
  return extract === null ? null : folderSource(extract)
}

/** `source`, with `overlay`'s text files in front of its own. */
export function withOverlay(source: CopySource, overlay: ReadonlyMap<string, string>): CopySource {
  const enc = new TextEncoder()
  return {
    has: (path) => overlay.has(path) || source.has(path),
    read: (path) => {
      const text = overlay.get(path)
      return text === undefined ? source.read(path) : { flag: 1, data: enc.encode(text) }
    }
  }
}

/** A HW2 player class's own sprite sheet, which AE dyes in the player's colours. */
const HW2_PLAYER_SHEET = /^players\/(?:paladin|ranger|rogue|wizard|warlock)\/[^/]+\.tif$/

const scriptIndexes = new Map<string, ScriptIndex>()

/** Every `scripts/*.as` a source holds, indexed by declaration; cached per source. */
export function scriptIndexOf(source: BinSource): ScriptIndex {
  let index = scriptIndexes.get(source.label)
  if (index === undefined) {
    const dec = new TextDecoder('utf-8', { ignoreBOM: true })
    const files: { path: string; text: string }[] = []
    for (const path of source.list()) {
      if (!path.startsWith('scripts/') || !path.endsWith('.as')) continue
      const f = source.read(path)
      if (f !== null) files.push({ path, text: dec.decode(f.data) })
    }
    index = indexScripts(files)
    scriptIndexes.set(source.label, index)
  }
  return index
}

/** Every class a source's meta-scripts (`scripts/**.mas`) register as an SValue object. */
function svoOf(source: BinSource): Map<string, SvoSpec> {
  const dec = new TextDecoder('utf-8', { ignoreBOM: true })
  const out = new Map<string, SvoSpec>()
  for (const path of source.list()) {
    if (!path.startsWith('scripts/') || !path.endsWith('.mas')) continue
    const f = source.read(path)
    if (f !== null) for (const [name, spec] of svoRegistrations(dec.decode(f.data))) out.set(name, spec)
  }
  return out
}

/** HW2's scripts and the user's own AE's, for carrying the classes HW2 units need; null without AE. */
export function hw2Scripts(
  hw2: BinSource,
  ae: BinSource | null
): { source: ScriptIndex; ae: ScriptBase; patches: readonly ScriptPatch[]; svo: ReadonlyMap<string, SvoSpec> } | null {
  if (ae === null) return null
  const aeSvo = svoOf(ae)
  const svo = new Map([...svoOf(hw2)].filter(([name]) => !aeSvo.has(name)))
  return { source: scriptIndexOf(hw2), ae: scriptBase(scriptIndexOf(ae)), patches: HW2_SCRIPT_PATCHES, svo }
}

/**
 * The Hammerwatch 2 files a scenario must carry for the `hw2/` paths it uses
 * (`DungeonResult.customAssets`), read from the user's own HW2 install.
 * Null when there's nothing to copy; a plan with one error when HW2 isn't
 * usable.
 */
export function hw2CopyPlan(
  hw2Path: string,
  aePath: string,
  roots: readonly string[],
  /** text files read over HW2's own, by HW2 path: the HW2 classes' translated skills and units */
  overlay: ReadonlyMap<string, string> = new Map()
): CopyPlan | null {
  if (roots.length === 0) return null
  const hw2 = hw2Sources(hw2Path)
  if (hw2 === null) {
    return {
      files: [],
      keptAe: [],
      notes: [],
      errors: ['This campaign uses Hammerwatch 2 content: load your Hammerwatch 2 folder with Load custom.']
    }
  }
  const ae = aeBinSource(aePath)
  return planCopy({
    roots,
    prefix: 'hw2/',
    source: overlay.size === 0 ? hw2.primary : withOverlay(hw2.primary, overlay),
    plain: hw2.unpacked,
    ae,
    aeClasses: AE_CLASSES,
    aeEvents: AE_EVENTS,
    scripts: hw2Scripts(hw2.primary, ae),
    filePatches: HW2_FILE_PATCHES,
    sounds: hw2SoundSource(hw2.sfxBank, hw2.stringsBank),
    dyeable: (path) => HW2_PLAYER_SHEET.test(path),
    defenceDivisor: HW2_DEFENCE_DIVISOR
  })
}
