/**
 * Which files of another game a scenario must carry, and their rewritten
 * text (experimental "Load custom"; docs/discovery/hammerwatch-2-assets.md).
 * Pure: the sources are passed in.
 *
 * The generator names the source's files under a prefix (`hw2/doodads/walls/
 * crypt/h_32.unit`). Those are the ROOTS. Each is found in the source at its
 * own path (`doodads/walls/crypt/h_32.unit`), and everything it names is
 * followed: includes, textures, effects, other units. A followed file is either
 *
 *   - SHIPPED under the prefix, its absolute references to other shipped files
 *     rewritten to match (relative ones, `./base.png`, stay valid as they are);
 *   - KEPT at AE's path when AE has it and it must stay AE's: `system/`
 *     (materials, shaders: the engine's own), or a leaf file (a texture) whose
 *     bytes AE already has, so the pack doesn't carry a second copy;
 *   - or MISSING from the source: noted, and left as written (most are inside
 *     editor-only `%if` branches).
 *
 * Unit text also loses what only the other game defines: its actor `team`,
 * `loot` and `gore` tables, and sound events AE doesn't know. A unit whose
 * behaviour names a script class AE doesn't have can't run, which is an error.
 */

import { dirOf, extractRefs, isTextAsset, maskComments, readBlocks, resolveRelative } from './refs'
import { binarySvalToText } from '../h1c/read'
import type { Ref } from './refs'
import { bakeTintSheet, compileRawTif, encodePng, parseColorize, readTintSheet } from './layeredTif'
import type { TintSheet } from './layeredTif'
import { planScripts } from './scriptPlan'
import type { ScriptBase, ScriptIndex, ScriptPatch, SvoSpec } from './scriptPlan'

export interface CopySourceFile {
  flag: number
  data: Uint8Array
}

export interface CopySource {
  has(path: string): boolean
  read(path: string): CopySourceFile | null
}

export interface CopyInput {
  /** the generator's paths, all under `prefix` */
  roots: readonly string[]
  /** `hw2/` */
  prefix: string
  /** the other game's files: its pack, or its extract */
  source: CopySource
  /** its extract, preferred for textures (plain PNGs rather than compiled ones) */
  plain?: CopySource | null
  /** AE's own files, to keep what AE already has; null skips that */
  ae: CopySource | null
  /** class names AE's scripts declare */
  aeClasses: ReadonlySet<string>
  /** FMOD events AE's assets name */
  aeEvents: ReadonlySet<string>
  /**
   * The other game's scripts and AE's, to carry the classes its units need and
   * AE lacks (scriptPlan.ts). Without them, such a unit is an error.
   */
  scripts?: { source: ScriptIndex; ae: ScriptBase; patches?: readonly ScriptPatch[]; svo?: ReadonlyMap<string, SvoSpec> } | null
  /**
   * Edits to the other game's own text files as they're carried, by source path:
   * every `find` becomes `replace` (HW2's Blight made mortal in his immortal
   * states, hw2/filePatches.ts). One that no longer matches a carried file is an
   * error: the other game changed.
   */
  filePatches?: readonly FilePatch[]
  /**
   * The other game's sound effects (hw2/sounds.ts). An event AE lacks that this
   * resolves ships as an entry of `<prefix>sounds/sounds.sbnk`, its samples as
   * `.ogg` files beside it; one it can't is blanked, as without it.
   */
  sounds?: SoundSource | null
  /**
   * `.tif` sheets that ship as sheets, compiled, never swapped for the `.png`
   * beside them or baked: a player class's, which AE dyes in the player's colours.
   */
  dyeable?: (path: string) => boolean
  /**
   * What a monster's own armor and resistances (`actors/` units) are divided by,
   * to fit them to AE's player damage (scaleDefences). Unset leaves them as written.
   */
  defenceDivisor?: number
}

/** An actor's armor or elemental resistance, written as a plain number. */
const DEFENCE = /(<int name="(?:armor|res-(?:fire|ice|lightning|poison))">)(-?\d+)(<\/int>)/g
/** The effect whose `armor` is the attacker's armor penetration, not the actor's armor. */
const PENETRATION_CLASS = 'DamagePenetration'

/**
 * A unit's own armor and resistances divided by `divisor`, rounded, sign kept (a
 * weakness stays one). Both games cut a hit to 1/(1 + armor/100) of itself and
 * never below 1 (Armor.as), but HW2's late monsters are armored for HW2's damage:
 * against AE's players a Rotten Templar's 200 left a third of every hit, and a
 * hit of 4 or less came out as 1 (2026-12-16; ÷5, the user's choice). An
 * `armor` inside a `DamagePenetration` effect is the attacker's penetration
 * and stays; a macro argument (`%%def%%`) isn't a number and stays.
 */
export function scaleDefences(text: string, divisor: number): string {
  const TOKENS = /<dict\b[^>]*?(\/?)>|<\/dict>|<string name="class">([\w:]+)<\/string>/g
  // the class of each open dict, innermost last
  const open: Array<string | undefined> = []
  let at = 0
  return text.replace(DEFENCE, (whole, head: string, value: string, tail: string, offset: number) => {
    TOKENS.lastIndex = at
    for (let m = TOKENS.exec(text); m !== null && m.index < offset; m = TOKENS.exec(text)) {
      if (m[0] === '</dict>') open.pop()
      else if (m[2] !== undefined) {
        if (open.length > 0 && open[open.length - 1] === undefined) open[open.length - 1] = m[2]
      } else if (m[1] !== '/') open.push(undefined)
      at = TOKENS.lastIndex
    }
    if (open[open.length - 1] === PENETRATION_CLASS) return whole
    return `${head}${Math.round(Number(value) / divisor)}${tail}`
  })
}

/** What an event plays, and its samples as Ogg files. */
export interface SoundSource {
  /** an event's samples (any one plays), or null when there's nothing to play */
  resolve(event: string): { samples: ReadonlyArray<{ index: number; name: string }>; looping: boolean } | null
  ogg(index: number): Uint8Array
}

/**
 * Most `<source>`s one carried sound lists. Doombringer's take-off listed 52 and
 * AE quit as his arena started (0xc0000409 in ucrtbase, no log line, 2026-11-28);
 * HW2's horde guard's 20 played fine.
 */
export const MAX_SOUND_SOURCES = 16

/** Where the carried sound effects' bank ships, under the prefix. */
export const SOUND_BANK = 'sounds/sounds.sbnk'

/** One edit to a carried text file: every `find` in it becomes `replace`. */
export interface FilePatch {
  path: string
  find: string
  replace: string
  /** why it's needed */
  why: string
}

export interface CopiedFile {
  /** where the scenario ships it */
  path: string
  data: Uint8Array
  /** 1 plain, 3 already compiled (a texture from a pack) */
  flag: number
}

export interface CopyPlan {
  files: CopiedFile[]
  /** source paths kept at AE's path */
  keptAe: string[]
  notes: string[]
  errors: string[]
}

/** Bounds the walk on a malformed source; a real closure is a few hundred files. */
export const MAX_COPY_FILES = 20_000

/** Unit parameters naming the other game's own tables. */
const FOREIGN_PARAMS = /[ \t]*<string name="(?:team|loot|gore)">[^<]*<\/string>[ \t]*\r?\n?/g
/**
 * The same for a player class's own units (`players/`), but team `player`
 * stays: AE has it, and a player's summon needs it (HW2's ranger wolf, stripped
 * to no team, attacked its owner, 2026-11-30). AE's gargoyle and the Druid
 * mod's fairies are `PlayerOwnedActor`s of team `player` too. Monsters keep
 * the plain strip: HW2's Empire soldiers name `player` only in a state their
 * HW2 boss fight sets, and they are confirmed in game as they are.
 */
const FOREIGN_PARAMS_BUT_PLAYER = /[ \t]*<string name="(?:team|loot|gore)">(?!player<)[^<]*<\/string>[ \t]*\r?\n?/g
/**
 * A `SpawnLoot` action, whole. Its `loot` names one of the other game's loot
 * tables, which AE lacks; with that line stripped, AE's SpawnLoot dereferences
 * a missing table (Sinkage's death: "Null pointer access" in SpawnLoot.as).
 * AE's own end bosses drop nothing themselves either: an arena's loot is the
 * pickups its waves are set to. Its dict holds only strings, so the first
 * `</dict>` closes it.
 */
const SPAWN_LOOT = /[ \t]*<dict>\s*<string name="class">SpawnLoot<\/string>[\s\S]*?<\/dict>[ \t]*\r?\n?/g
/**
 * A tag condition. HW2 writes `tag has <tags>` (and `tag hasnt <tags>`); AE's
 * Conditional.as reads `tag <tags>`, always "has", so it took `has` for the tags
 * and choked on the list after it ("SValue::GetString can only be used on
 * strings, not array", Shock Widow's spew_web.unit). AE has no "hasnt".
 */
const TAG_HAS = /(<s>tag<\/s>)(\s*)<s>has<\/s>/g
const TAG_HASNT = /<s>tag<\/s>\s*<s>hasnt<\/s>/
/** A script class a file names, bare (`NewProjectile`) or in its namespace (`Skills::Charge`). */
const CLASS_NAMES = /\bclass="(\w+(?:::\w+)*)"|<string name="class">(\w+(?:::\w+)*)<\/string>/g

/** `Skills::Charge` as `Charge`: AE's runtime list holds bare names. */
function bareClass(cls: string): string {
  return cls.slice(cls.lastIndexOf(':') + 1)
}
const SOUND_EVENT = /event:\/[\w/\-.]+/g

/** Paths kept at AE's own copy, never shipped: the engine's materials and shaders. */
function pinnedToAe(path: string): boolean {
  return path.startsWith('system/')
}

/**
 * HW2 draws most actors from a `.tif` whose raw file packs 10 channels a pixel
 * (colour plus HW2's lighting layers); AE draws none of it, so the actor shows
 * only its shadow and elite ring. Most sit beside a `.png` of the same sheet
 * (troll_brute.tif / troll_brute.png), which is what ships instead.
 */
function isTif(path: string): boolean {
  return /\.tif$/i.test(path)
}

function pngOf(tif: string): string {
  return tif.slice(0, -4) + '.png'
}

/**
 * HW2 gives a movement's `speed` as a range (`<vec2 name="speed">1.7 2.0</vec2>`, often
 * through `%replace MOVE_SPEED "2.1 2.3"`); AE's MeleeMovement reads one float, and with a
 * vec2 the monster doesn't move ("'speed' needs to be float"). The range becomes its middle.
 */
const VEC2_SPEED = /<vec2 name="speed">([^<]*)<\/vec2>/g
const SPEED_RANGE = /^([ \t]*%replace[ \t]+\w*SPEED\w*[ \t]+)"(-?\d+(?:\.\d+)?)[ \t]+(-?\d+(?:\.\d+)?)"[ \t]*$/gm
const RANGE = /^\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*$/

function middle(a: string, b: string): string {
  return String(Number(((Number(a) + Number(b)) / 2).toFixed(3)))
}

function singleSpeeds(text: string): string {
  return text
    .replace(VEC2_SPEED, (_, v: string) => {
      const r = RANGE.exec(v)
      return `<float name="speed">${r === null ? v : middle(r[1], r[2])}</float>`
    })
    .replace(SPEED_RANGE, (_, head: string, a: string, b: string) => head + middle(a, b))
}

/** The texture file names inside a binary `.fbx` (bare, resolved beside the model). */
function fbxTextureNames(data: Uint8Array): string[] {
  let text = ''
  for (let i = 0; i < data.length; i++) text += String.fromCharCode(data[i])
  const names = new Set<string>()
  for (const m of text.matchAll(/[\w .-]+\.(?:png|tif|tga)/gi)) {
    const name = m[0].trim()
    if (name !== '') names.add(name)
  }
  return [...names].sort()
}

const MATERIAL_NAME =/<material name="([^"]+)"/g

/** `%replace A B`, either side bare or quoted (`%replace "0 -10" "0 6"`): A in [1]/[2], B in [3]/[4]. */
const REPLACE_MACRO = /^[ \t]*%replace[ \t]+(?:"([^"]*)"|(\S+))(?:[ \t]+(?:"([^"]*)"|(\S+)))?/gm
const MATERIAL_BLOCK = /<material name="([^"]+)"[^>]*>[\s\S]*?<\/material>/g

function materialNames(text: string): Set<string> {
  return new Set([...maskComments(text).matchAll(MATERIAL_NAME)].map((m) => m[1]))
}

/**
 * A `.mats` file holding only `names`, cut from the source's own copy: the
 * materials the other game added to a file pinned to AE's (HW2's
 * `system/default.mats` has `particle-storm`, AE's doesn't).
 */
function materialsFile(text: string, names: ReadonlySet<string>): string {
  const blocks: string[] = []
  for (const m of maskComments(text).matchAll(MATERIAL_BLOCK)) {
    if (names.has(m[1])) blocks.push('\t' + text.slice(m.index, m.index + m[0].length))
  }
  return `<materials>\n${blocks.join('\n')}\n</materials>\n`
}

/** A file reached from a root keeps that root's folder for its relative paths if it's textually included. */
function baseDirFor(path: string, includerBase: string): string {
  return path.endsWith('.inc') ? includerBase : dirOf(path)
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

/**
 * The carried sound effects: an `.sbnk` as AE's custom scenarios write theirs
 * (mistdeep's `sounds/sounds.sbnk`), one `<sound>` per event with a `<source>`
 * per sample it may play, and each sample once, as an `.ogg` beside it. An
 * event whose samples can't be converted is an error, since a unit names it.
 */
function soundFiles(
  prefix: string,
  sounds: ReadonlyMap<string, { event: string; samples: ReadonlyArray<{ index: number; name: string }>; looping: boolean }>,
  source: SoundSource,
  errors: string[]
): CopiedFile[] {
  const fileOf = new Map<number, string>()
  const taken = new Set<string>()
  const indices = [...new Set([...sounds.values()].flatMap((s) => s.samples.map((x) => x.index)))].sort((a, b) => a - b)
  const named = new Map([...sounds.values()].flatMap((s) => s.samples.map((x) => [x.index, x.name] as const)))
  for (const index of indices) {
    const base = named.get(index)!.replace(/[^\w.-]/g, '_')
    const name = taken.has(base.toLowerCase()) ? `${base}_${index}` : base
    taken.add(name.toLowerCase())
    fileOf.set(index, `${name}.ogg`)
  }
  const dir = SOUND_BANK.slice(0, SOUND_BANK.lastIndexOf('/') + 1)
  const out: CopiedFile[] = []
  const failed = new Set<number>()
  for (const index of indices) {
    try {
      out.push({ path: `${prefix}${dir}${fileOf.get(index)}`, data: source.ogg(index), flag: 1 })
    } catch (e) {
      failed.add(index)
      errors.push(`${prefix}${dir}${fileOf.get(index)}: ${(e as Error).message}`)
    }
  }
  let xml = '<soundbank>\n'
  for (const entry of [...sounds.keys()].sort()) {
    const s = sounds.get(entry)!
    xml += `  <!-- ${s.event.replace(/-{2,}/g, '-')} -->\n  <sound category="sfx" name="${entry}" volume="1" is3d="true" looping="${s.looping}">\n`
    for (const x of s.samples) if (!failed.has(x.index)) xml += `    <source res="./${fileOf.get(x.index)}" />\n`
    xml += '  </sound>\n'
  }
  xml += '</soundbank>\n'
  out.push({ path: `${prefix}${SOUND_BANK}`, data: new TextEncoder().encode(xml), flag: 1 })
  return out
}

export function planCopy(input: CopyInput): CopyPlan {
  const { prefix, source, ae } = input
  const notes: string[] = []
  const errors: string[] = []
  const text = new Map<string, { content: string; refs: Ref[] }>()
  const shipped = new Set<string>()
  const keptAe = new Set<string>()
  /** the ones of `keptAe` kept only because both games' files are the same */
  const sameInAe = new Set<string>()
  const missing = new Set<string>()
  const visited = new Set<string>()
  /** `file\nrefStart` of each `.tif` reference that keeps its `.tif` (no `.png` beside it) */
  const keptTif = new Set<string>()
  /** script classes the shipped units name and AE lacks → the first file naming each */
  const neededClasses = new Map<string, string>()
  /** a `.png` baked from a layered `.tif` with none beside it → the sheet, and the root whose colorize tints it */
  const baked = new Map<string, { tif: string; root: string }>()
  /** each root unit's `colorize` slots, from the first text of its closure that has them */
  const colorizeOf = new Map<string, Map<number, number[][]>>()
  /**
   * each loaded file's `%replace` macros, from its own text and its includes': a shared
   * include names its texture by macro (`./CARPETTYPE.png`, the carpet unit
   * setting `%replace CARPETTYPE carpet_plush_red`), which AE's preprocessor
   * substitutes at load. The walk must follow the substituted path.
   */
  const macrosOf = new Map<string, Map<string, string>>()
  const macroKey = (unit: string): string =>
    [...(macrosOf.get(unit) ?? new Map<string, string>())].map(([k, v]) => `${k}=${v}`).join(';')
  /**
   * `file\nrefStart` of each absolute reference written with a macro or a block argument whose
   * substituted path ships (`actors/…/PROJUNIT.unit` → `rock_splinter_1.unit`):
   * written under the prefix, so AE's substitution lands on the shipped file.
   */
  const macroTargets = new Map<string, Set<string>>()
  /** what each unit's own text and includes pass to each `%block` template (`blockCallsOf`) */
  const blockCalls = new Map<string, Map<string, string[][]>>()
  const layered = new Map<string, TintSheet | null>()
  // from the source itself (the pack, when the install has one), never the extract, so
  // a scenario's bytes don't depend on whether its maker unpacked HW2
  const layeredOf = (path: string): TintSheet | null => {
    if (!layered.has(path)) {
      const f = source.read(path)
      layered.set(path, f === null ? null : readTintSheet(f))
    }
    return layered.get(path)!
  }
  /** pinned `.mats` → the entries only the source has, shipped as a prefixed copy */
  const addedMaterials = new Map<string, Set<string>>()
  const matNames = new Map<string, { ae: Set<string>; source: Set<string> }>()
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
  /** a carried sound effect's bank entry → its event's samples and whether it loops */
  const sounds = new Map<string, { event: string; samples: ReadonlyArray<{ index: number; name: string }>; looping: boolean }>()
  const soundEntryOf = new Map<string, string | null>()
  /** what a carried file's sound event becomes: AE's own, a bank entry, or nothing */
  const soundRef = (event: string): string => {
    if (input.aeEvents.has(event)) return event
    const key = event.toLowerCase()
    if (!soundEntryOf.has(key)) {
      const found = input.sounds?.resolve(event) ?? null
      let entry: string | null = null
      if (found !== null) {
        const base = key.replace(/^event:\/(sfx\/)?/, '').replace(/[^a-z0-9_]/g, '_')
        entry = base
        for (let n = 2; sounds.has(entry); n++) entry = `${base}_${n}`
        if (found.samples.length > MAX_SOUND_SOURCES) notes.push(`${event}: ${found.samples.length} samples, the first ${MAX_SOUND_SOURCES} kept`)
        sounds.set(entry, { event: key, samples: found.samples.slice(0, MAX_SOUND_SOURCES), looping: found.looping })
      }
      soundEntryOf.set(key, entry)
    }
    const entry = soundEntryOf.get(key)!
    return entry === null ? '' : `${prefix}${SOUND_BANK}:${entry}`
  }

  const materialsOf =(path: string): { ae: Set<string>; source: Set<string> } | null => {
    let m = matNames.get(path)
    if (m === undefined) {
      const mine = source.read(path)
      const theirs = ae?.read(path) ?? null
      if (mine === null || theirs === null) return null
      m = { ae: materialNames(decoder.decode(theirs.data)), source: materialNames(decoder.decode(mine.data)) }
      matNames.set(path, m)
    }
    return m
  }

  /** A pinned `.mats:entry` AE lacks: ship the source's entry, or note it. */
  const checkMaterial = (from: string, target: string, entry: string): void => {
    const m = materialsOf(target)
    if (m === null || m.ae.has(entry)) return
    if (!m.source.has(entry)) {
      notes.push(`${from}: no material ${target}:${entry}`)
      return
    }
    let set = addedMaterials.get(target)
    if (set === undefined) addedMaterials.set(target, (set = new Set()))
    set.add(entry)
  }

  const readText = (path: string): { content: string; refs: Ref[] } | null => {
    const cached = text.get(path)
    if (cached !== undefined) return cached
    const f = source.read(path)
    if (f === null) return null
    let content: string
    if (f.flag === 3) {
      // a compiled text asset (HW2's pack holds every .pfb as binary SVAL): back to text, so
      // its paths can be followed and rewritten, and AE reads it as a plain file
      try {
        content = binarySvalToText(f.data)
      } catch (e) {
        const plain = input.plain?.read(path) ?? null
        if (plain === null || plain.flag === 3) {
          notes.push(`${path}: compiled, and the copy can't read it (${(e as Error).message}); left out`)
          return null
        }
        content = decoder.decode(plain.data)
      }
    } else content = decoder.decode(f.data)
    const entry = { content, refs: extractRefs(content) }
    text.set(path, entry)
    return entry
  }

  /**
   * Every `%block` line of a unit and its includes, by template name. The line may sit in
   * another file than the template (`thief_bandit.inc` calls `_thief_skills_bandit.inc`'s
   * SkillThrowingKnives), so the closure is read before any path in it is resolved.
   */
  const blockCallsOf = (unit: string): Map<string, string[][]> => {
    const known = blockCalls.get(unit)
    if (known !== undefined) return known
    const calls = new Map<string, string[][]>()
    blockCalls.set(unit, calls)
    const seen = new Set([unit])
    for (const path of seen) {
      const t = readText(path)
      if (t === null) continue
      for (const c of readBlocks(t.content).calls) calls.set(c.name, [...(calls.get(c.name) ?? []), c.values])
      for (const r of t.refs) if (r.path.endsWith('.inc') && !r.relative) seen.add(r.path)
    }
    return calls
  }
  /**
   * What a reference names once loaded: its `%replace` macros substituted, and, inside a
   * `%defblock`, one path for each `%block` line that uses it (Dace Arden's
   * `%%SKULLUNIT%%.unit` is `skull_bomb.unit` and `skull_bomb_upgraded.unit`).
   */
  const namesOf = (ref: Ref, content: string, unit: string): string[] => {
    let named = ref.path
    for (const [k, v] of macrosOf.get(unit) ?? []) named = named.split(k).join(v)
    if (!named.includes('%%')) return [named]
    const def = readBlocks(content).defs.find((d) => d.start <= ref.start && ref.end <= d.end)
    const calls = def === undefined ? [] : (blockCallsOf(unit).get(def.name) ?? [])
    const paths = calls.map((values) => def!.args.reduce((p, arg, i) => p.split(`%%${arg}%%`).join(values[i] ?? ''), named))
    // an argument a template passes on to another isn't followed: the path stays as written
    return paths.length === 0 ? [named] : [...new Set(paths)]
  }

  // phase 1: walk, deciding each file's fate. A text file is read once, but
  // its RELATIVE references depend on the unit including it, so a file is
  // visited once per base folder.
  // `unit` is the file the game loads it for: an include shares its includer's macros,
  // and a unit it names starts its own (Doombringer's three shooters each set PROJUNIT)
  const queue: Array<[path: string, base: string, root: string, unit: string]> = []
  const unitFor = (path: string, unit: string): string => (path.endsWith('.inc') ? unit : path)
  for (const root of [...input.roots].sort()) {
    if (!root.startsWith(prefix)) {
      errors.push(`${root} is not under ${prefix}`)
      continue
    }
    const path = root.slice(prefix.length)
    if (!source.has(path)) {
      errors.push(`${root}: not in the source`)
      continue
    }
    shipped.add(path)
    queue.push([path, baseDirFor(path, dirOf(path)), path, path])
  }
  while (queue.length > 0) {
    const [path, base, root, unit] = queue.shift()!
    // an include reached under other macros names other files, so it's visited again
    const key = `${path}\n${base}\n${macroKey(unit)}`
    if (visited.has(key)) continue
    visited.add(key)
    if (visited.size > MAX_COPY_FILES) {
      errors.push(`more than ${MAX_COPY_FILES} files to copy; stopped`)
      break
    }
    if (/\.fbx$/i.test(path)) {
      // a model names its textures bare, found beside it; the binary isn't rewritten
      const model = source.read(path)
      for (const name of model === null ? [] : fbxTextureNames(model.data)) {
        const target = resolveRelative(dirOf(path), name)
        if (target !== null && source.has(target)) shipped.add(target)
      }
      continue
    }
    if (!isTextAsset(path)) continue
    const t = readText(path)
    if (t === null) continue
    if (!colorizeOf.has(root)) {
      const slots = parseColorize(maskComments(t.content))
      if (slots.size > 0) colorizeOf.set(root, slots)
    }
    for (const m of maskComments(t.content).matchAll(REPLACE_MACRO)) {
      let found = macrosOf.get(unit)
      if (found === undefined) macrosOf.set(unit, (found = new Map()))
      found.set(m[1] ?? m[2], m[3] ?? m[4] ?? '')
    }
    for (const [ref, named] of t.refs.flatMap((r) => namesOf(r, t.content, unit).map((n) => [r, n] as const))) {
      let target = ref.relative ? resolveRelative(base, named) : named
      if (!ref.relative && named !== ref.path) {
        // a shared include may be reached under several macros: any of its targets shipping prefixes it
        const key = `${path}\n${ref.start}`
        let set = macroTargets.get(key)
        if (set === undefined) macroTargets.set(key, (set = new Set()))
        set.add(named)
      }
      if (target === null) {
        notes.push(`${path}: ${ref.path} climbs out of the assets`)
        continue
      }
      if (isTif(target)) {
        // the colour sheet beside it draws in AE; without one, the sheet stays (compiled).
        // A player's sheet always stays: AE dyes it in the player's colours.
        const png = pngOf(target)
        if (input.dyeable?.(target) === true) keptTif.add(`${path}\n${ref.start}`)
        else if (source.has(png)) target = png
        else if (baked.has(png) || layeredOf(target) !== null) {
          if (!baked.has(png)) baked.set(png, { tif: target, root })
          continue
        } else keptTif.add(`${path}\n${ref.start}`)
      }
      if (pinnedToAe(target) && target.endsWith('.mats') && ref.entry !== undefined && !ref.relative) {
        checkMaterial(path, target, ref.entry)
      }
      // AE's copy serves a path written in full, but `./clear.png` in a carried file is looked for
      // under the prefix: Wayne's hideout's water tileset kept AE's, and its water edges had none
      if (ref.relative && sameInAe.delete(target)) {
        keptAe.delete(target)
        shipped.add(target)
      }
      if (shipped.has(target) || keptAe.has(target) || missing.has(target)) {
        if (shipped.has(target)) queue.push([target, baseDirFor(target, base), root, unitFor(target, unit)])
        continue
      }
      if (pinnedToAe(target)) {
        keptAe.add(target)
        continue
      }
      // a font AE has stays AE's: HW2's arial11.fnt draws from a 23 MB arialuni.ttf
      if (target.startsWith('gui/fonts/') && ae?.has(target) === true) {
        keptAe.add(target)
        continue
      }
      if (!source.has(target)) {
        // AE's own file of that name serves (it was never the other game's), else it's absent
        if (ae?.has(target) === true) keptAe.add(target)
        else missing.add(target)
        continue
      }
      if (!isTextAsset(target) && !ref.relative && ae !== null) {
        const mine = source.read(target)
        const theirs = ae.read(target)
        if (mine !== null && theirs !== null && mine.flag === theirs.flag && sameBytes(mine.data, theirs.data)) {
          keptAe.add(target)
          sameInAe.add(target)
          continue
        }
      }
      shipped.add(target)
      queue.push([target, baseDirFor(target, base), root, unitFor(target, unit)])
    }
  }
  for (const m of [...missing].sort()) notes.push(`not in the source: ${m}`)

  // phase 2: the shipped files, text rewritten
  const encoder = new TextEncoder()
  const files: CopiedFile[] = []
  for (const path of [...shipped].sort()) {
    if (isTextAsset(path)) {
      const t = readText(path)
      if (t === null) continue
      let out = ''
      let last = 0
      for (const ref of t.refs) {
        const swap = isTif(ref.path) && !keptTif.has(`${path}\n${ref.start}`)
        const written = swap ? pngOf(ref.path) : ref.path
        const added = ref.entry !== undefined && addedMaterials.get(written)?.has(ref.entry) === true
        const viaMacro = [...(macroTargets.get(`${path}\n${ref.start}`) ?? [])].some((t) => shipped.has(t))
        const prefixed = !ref.relative && (shipped.has(written) || baked.has(written) || added || viaMacro)
        if (!swap && !prefixed) continue
        out += t.content.slice(last, ref.start) + (prefixed ? prefix : '') + written
        last = ref.end
      }
      out += t.content.slice(last)
      for (const patch of input.filePatches ?? []) {
        if (patch.path !== path) continue
        if (!out.includes(patch.find)) {
          errors.push(`${prefix}${path}: a file patch no longer matches ("${patch.find}")`)
          continue
        }
        out = out.split(patch.find).join(patch.replace)
      }
      if (/\.(sval|pfb)$/.test(path)) out = out.replace(SOUND_EVENT, soundRef)
      // a player class's skill files test tags the HW2 way too (the warlock's floating
      // actions: "SValue::GetString can only be used on strings, not array", 2026-12-01)
      if (path.startsWith('players/') && path.endsWith('.sval')) out = out.replace(TAG_HAS, '$1$2')
      if (path.endsWith('.unit') || path.endsWith('.inc')) {
        out = singleSpeeds(out.replace(SPAWN_LOOT, '').replace(path.startsWith('players/') ? FOREIGN_PARAMS_BUT_PLAYER : FOREIGN_PARAMS, '')).replace(TAG_HAS, '$1$2')
        if (input.defenceDivisor !== undefined && path.startsWith('actors/')) out = scaleDefences(out, input.defenceDivisor)
        if (TAG_HASNT.test(out)) notes.push(`${prefix}${path}: a "tag hasnt" condition, which AE can't read`)
        out = out.replace(SOUND_EVENT, soundRef)
      }
      // a unit's behaviours, and a skill file's skills, actions, effects and modifiers;
      // a commented-out block is never loaded, so its classes aren't needed
      if (/\.(unit|inc|sval|pfb)$/.test(path)) {
        const unit = /\.(unit|inc)$/.test(path)
        for (const m of maskComments(out).matchAll(CLASS_NAMES)) {
          const cls = m[1] ?? m[2]
          // A unit's namespaced classes (`Projectile::TimeToLive`) stay uncarried, as
          // the HW2 bosses were confirmed in game: AE skips a modifier it lacks, and
          // HW2's projectile modifiers are cut from a NewProjectile.as far from AE's.
          if (unit && cls.includes('::')) continue
          if (input.aeClasses.has(bareClass(cls))) continue
          if (!neededClasses.has(cls)) neededClasses.set(cls, `${prefix}${path}`)
        }
      }
      files.push({ path: prefix + path, data: encoder.encode(out), flag: 1 })
    } else {
      // a .tif only ships when it couldn't be read as a tinted sheet (it would have been baked)
      const plain = isTif(path) ? null : (input.plain?.read(path) ?? null)
      const f = plain ?? source.read(path)
      if (f === null) continue
      if (isTif(path) && input.dyeable?.(path) === true) {
        // a raw sheet draws as nothing in a scenario: it ships compiled, as AE's packer would
        const data = f.flag === 3 ? f.data : compileRawTif(f.data)
        if (data === null) errors.push(`${prefix}${path}: a player sheet AE's packer wouldn't take`)
        else files.push({ path: prefix + path, data, flag: 3 })
        continue
      }
      if (isTif(path)) notes.push(`${prefix}${path}: not a sheet the copy can read, shipped as is; AE may not draw it`)
      files.push({ path: prefix + path, data: f.data, flag: f.flag })
    }
  }
  for (const [path, names] of [...addedMaterials].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const f = source.read(path)
    if (f === null) continue
    files.push({ path: prefix + path, data: encoder.encode(materialsFile(decoder.decode(f.data), names)), flag: 1 })
    notes.push(`${prefix}${path}: ${[...names].sort().join(', ')} (materials AE's ${path} lacks)`)
  }
  for (const [png, { tif, root }] of [...baked].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const sheet = layeredOf(tif)!
    const slots = colorizeOf.get(root)
    if (slots === undefined) notes.push(`${prefix}${png}: baked from ${tif} with no colorize (left grey)`)
    files.push({ path: prefix + png, data: encodePng(sheet.width, sheet.height, bakeTintSheet(sheet, slots ?? new Map())), flag: 1 })
  }
  // the script classes AE lacks: carried from the other game's scripts when it has them
  if (neededClasses.size > 0) {
    const missing = new Set(neededClasses.keys())
    if (input.scripts != null) {
      const plan = planScripts(neededClasses.keys(), input.scripts.source, input.scripts.ae, input.scripts.patches, input.scripts.svo)
      if (plan.error !== undefined) errors.push(plan.error)
      missing.clear()
      for (const cls of plan.missing) missing.add(cls)
      for (const f of [...plan.files, ...(plan.compat === null ? [] : [plan.compat])]) {
        files.push({ path: f.path, data: encoder.encode(f.text), flag: 1 })
      }
      if (plan.files.length + (plan.compat === null ? 0 : 1) > 0) {
        notes.push(`scripts carried for ${[...neededClasses.keys()].filter((c) => !missing.has(c)).sort().join(', ')}`)
      }
    }
    for (const cls of [...missing].sort()) {
      errors.push(`${neededClasses.get(cls)}: needs the script class ${cls}, which AE doesn't have`)
    }
  }
  if (sounds.size > 0) files.push(...soundFiles(prefix, sounds, input.sounds!, errors))
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  return { files, keptAe: [...keptAe].sort(), notes, errors: [...new Set(errors)] }
}
