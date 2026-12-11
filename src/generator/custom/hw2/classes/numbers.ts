/**
 * The numbers a talent's shop text shows: HW2's `description-params` lines
 * ("Chance: 25% | 50% | 75%"), each level's value in AE's number where the
 * table changed it.
 *
 * Each line is matched to the setting it shows: a bind or a level's own
 * number (`cooldown`, `mana-cost`), over HW2's levels, through the way HW2
 * wrote it (as is, milliseconds as seconds, a fraction as a percentage, a
 * multiplier as a percentage up or down, or a fixed ratio). A matched line
 * prints the translated setting the same way; a line matched to nothing keeps
 * HW2's text. What AE can't use goes: stamina; damage per player level once
 * the table made it 0; a time the table made forever (a negative `ttl`). A weapon multiple or a damage per attribute the table
 * made flat damage prints as plain damage. `text.ts` `HW2_TALENT_NUMBERS` sets
 * a line by hand where neither does.
 *
 * Pure.
 */
import type { SvalNode } from '../../../ae/sval'

/** One HW2 `description-params` line: its key, its English label (no colon) and its values by level. */
export interface ParamLine {
  key: string
  label: string
  values: string[]
}

const get = (n: SvalNode, name: string): SvalNode | undefined => n.children.find((c) => c.name === name)

/** `.status_effect.freeze_minor` → Minor Freeze (HW2's own text is in a file the copy doesn't read). */
function statusName(s: string): string {
  const m = /^\.status_effect\.(\w+?)(?:_(minor|greater))?$/.exec(s)
  if (m === null) return s
  const title = (w: string): string => w.replace(/(^|_)(\w)/g, (_a, sep: string, c: string) => `${sep === '' ? '' : ' '}${c.toUpperCase()}`)
  return `${m[2] === undefined ? '' : `${title(m[2])} `}${title(m[1])}`
}

/** Labels HW2's English file lacks. */
const MISSING_LABELS: Readonly<Record<string, string>> = {
  '.skills.desc.params.fiend.max': 'Max Fiends',
  '.skills.desc.params.projectile.dmg': 'Projectile Damage'
}

/**
 * A dict's HW2 number lines, labels from its English text. HW2 writes a line as
 * `<array><s>key</s>[<b>t</b>]<s>.label</s><s>value</s>…</array>`, or in a
 * `<dict>` as `<array name="key"><s>.label</s>…`.
 */
export function paramLines(dict: SvalNode, lang: ReadonlyMap<string, string>): ParamLine[] {
  const out: ParamLine[] = []
  for (const p of get(dict, 'description-params')?.children ?? []) {
    const strings = p.children.filter((c) => c.tag === 's' || c.tag === 'string').map((c) => c.text.trim())
    const at = strings.findIndex((s) => s.startsWith('.skills.'))
    if (at < 0) continue
    const key = p.name ?? (at > 0 ? strings[0] : strings[at])
    const label = lang.get(strings[at].slice(1)) ?? MISSING_LABELS[strings[at]] ?? key
    out.push({ key, label: label.replace(/:\s*$/, '').trim(), values: strings.slice(at + 1).map(statusName) })
  }
  return out
}

/** A level's numbers by name: its own (`cooldown`, `mana-cost`) and its binds'. */
function levelNumbers(level: SvalNode): Map<string, number> {
  const out = new Map<string, number>()
  const skill = get(level, 'skill') ?? level
  const take = (n: SvalNode): void => {
    if (n.name === undefined || !/^(int|float)$/.test(n.tag)) return
    const v = Number(n.text.trim())
    if (Number.isFinite(v)) out.set(n.name, v)
  }
  skill.children.forEach(take)
  for (const b of get(skill, 'binds')?.children ?? []) take(b)
  return out
}

/** Each level's numbers, a later level keeping what it doesn't set (HW2's upgrades list only what changes). */
export function cumulativeNumbers(levels: readonly SvalNode[]): Array<Map<string, number>> {
  const out: Array<Map<string, number>> = []
  let acc = new Map<string, number>()
  for (const l of levels) {
    acc = new Map([...acc, ...levelNumbers(l)])
    out.push(acc)
  }
  return out
}

interface Shown {
  sign: string
  n: number
  suffix: string
}

function parseShown(s: string): Shown | undefined {
  const m = /^([+-]?)(\d+(?:\.\d+)?)\s*(%|s)?$/.exec(s.trim())
  return m === null ? undefined : { sign: m[1], n: Number(m[2]), suffix: m[3] ?? '' }
}

/** A way HW2 wrote a setting, for the units it writes it in ('' none, `s`, `%`). */
type Transform = { name: string; units: string; to: (x: number) => number }

const TRANSFORMS: readonly Transform[] = [
  { name: 'as is', units: '%', to: (x) => x },
  { name: 'ms as s', units: 's', to: (x) => x / 1000 },
  { name: 'fraction as %', units: '%', to: (x) => x * 100 },
  { name: 'multiplier up as %', units: '%', to: (x) => (x - 1) * 100 },
  { name: 'multiplier down as %', units: '%', to: (x) => (1 - x) * 100 }
]

/** A transform fits a line in these units: a plain number is a count or milliseconds as seconds (Wall of Flames' "Duration: 8"). */
const fits = (t: Transform, suffix: string): boolean => (suffix === '' ? t.name === 'as is' || t.name === 'ms as s' : t.units.includes(suffix) || (suffix === 's' && t.name === 'as is'))

/**
 * A setting's value in AE: a damage the build split by its weapon's elements
 * (translate.ts `elementBind`: `dagger-dmg` and `dagger-dmg__poison`) summed.
 */
function total(m: ReadonlyMap<string, number>, site: string): number | undefined {
  const own = m.get(site)
  if (own === undefined) return undefined
  let sum = own
  for (const [k, v] of m) if (k.startsWith(`${site}__`)) sum += v
  return sum
}

const close = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b))

/** What a line shows: a setting through a transform. */
export interface Match {
  site: string
  to: (x: number) => number
  /** decimals to print: a ratio's, as many as HW2's line had */
  decimals?: number
}

/**
 * The setting a line shows over HW2's levels: one whose every level reads as
 * the line's value there (a line shorter than the levels repeats its last).
 * Undefined: none, or two that disagree in AE.
 */
export function matchLine(line: ParamLine, hw2: ReadonlyArray<ReadonlyMap<string, number>>, ae: ReadonlyArray<ReadonlyMap<string, number>>): Match | undefined {
  const shown = line.values.map(parseShown)
  if (shown.length === 0 || shown.some((s) => s === undefined)) return undefined
  const at = (k: number): Shown => shown[Math.min(k, shown.length - 1)]!
  const seqOf = (site: string): number[] | undefined => {
    const seq = hw2.map((m) => m.get(site))
    return seq.some((v) => v === undefined) ? undefined : (seq as number[])
  }
  // the setting the line is named for (`cooldown`, `mana-cost`), read loosely: HW2 rounds its text (90 ms as "0.1s")
  const named = seqOf(line.key)
  if (named !== undefined) {
    const loose = (a: number, b: number): boolean => Math.abs(a - b) <= Math.max(0.011, 0.12 * Math.abs(b))
    const t = TRANSFORMS.find((tr) => fits(tr, at(0).suffix) && named.every((v, k) => loose(Math.abs(tr.to(v)), at(k).n)))
    if (t !== undefined) return { site: line.key, to: t.to }
  }
  const hits: Match[] = []
  for (const site of new Set(hw2.flatMap((m) => [...m.keys()]))) {
    const values = seqOf(site)
    if (values === undefined) continue
    const t = TRANSFORMS.find((tr) => fits(tr, at(0).suffix) && values.every((v, k) => close(Math.abs(tr.to(v)), at(k).n)))
    if (t !== undefined) {
      hits.push({ site, to: t.to })
      continue
    }
    // twice or three times a plain number (Meteor's bind dealt as physical and as fire: 200 a bind, 400 shown), over levels that differ
    const distinct = new Set(values).size > 1 && shown.length > 1
    const r = values[0] === 0 || at(0).suffix !== '' ? undefined : [2, 3].find((n) => close(at(0).n, values[0] * n))
    if (distinct && r !== undefined && values.every((v, k) => close(v * r, at(k).n))) hits.push({ site, to: (x) => x * r, decimals: 0 })
  }
  if (hits.length === 0) return undefined
  // two settings that read alike are one if AE reads them alike too
  const render = (h: Match): string => ae.map((m) => h.to(total(m, h.site) ?? NaN).toFixed(4)).join(",")
  return new Set(hits.map(render)).size === 1 ? hits[0] : undefined
}

function fmt(n: number, decimals = 2): string {
  const p = 10 ** decimals
  return String(Math.round(n * p) / p)
}

const STAMINA = /stamina/i
const PER_LEVEL = /\bper (player )?level\b/i
const WEAPON = /^(mainhand|offhand|weapon)\s+/i
const PER_ATTRIBUTE = /\s+per\s+(strength|dexterity|intelligence|intellgence|armor)$/i

/** A weapon multiple's or a damage per attribute's label, as the flat damage the table made it ("Mainhand Damage" → "Damage"). */
const isFlat = (label: string): boolean => WEAPON.test(label) || PER_ATTRIBUTE.test(label)
const flatLabel = (label: string): string => label.replace(WEAPON, '').replace(PER_ATTRIBUTE, '').replace(/^\w/, (c) => c.toUpperCase())

/** By hand: a line's values by level, or null to drop it. */
export type LineOverride = readonly string[] | null

/**
 * Where a shown line's numbers came from: set by hand, HW2's text (no setting
 * matched, or the table left it), or AE's setting.
 */
export type LineSource = 'hand' | 'hw2 text' | 'hw2 kept' | 'ae'

/** A level's shown line and where it came from. */
export interface ShownLine {
  text: string
  key: string
  source: LineSource
}

/**
 * Each AE level's shown lines ("Chance: 25%"), for levels `ae` of a talent
 * whose HW2 levels were `hw2`. `overrides` by line key.
 */
export function numberLines(
  lines: readonly ParamLine[],
  hw2: ReadonlyArray<ReadonlyMap<string, number>>,
  ae: ReadonlyArray<ReadonlyMap<string, number>>,
  overrides: Readonly<Record<string, LineOverride>> = {}
): ShownLine[][] {
  const out: ShownLine[][] = ae.map(() => [])
  const hw2Text = (line: ParamLine, source: LineSource, values: readonly string[]): void =>
    ae.forEach((_, k) => out[k].push({ text: `${line.label}: ${values[Math.min(k, values.length - 1)]}.`, key: line.key, source }))
  for (const line of lines) {
    const own = overrides[line.key]
    if (own === null) continue
    if (own !== undefined) {
      hw2Text(isFlat(line.label) ? { ...line, label: flatLabel(line.label) } : line, 'hand', own)
      continue
    }
    // AE has no stamina, and the table made damage per player level 0 (table.ts rule)
    if (STAMINA.test(line.label) || STAMINA.test(line.key) || PER_LEVEL.test(line.label)) continue
    const m = matchLine(line, hw2, ae)
    if (m === undefined) {
      // HW2 wrote a talent's cooldown as what it adds to the skill's, but the talent sets the whole
      // cooldown (Barrier 16 s, Ice Block 24 s: "+8s"), which the table's change to the skill's doesn't move
      const own = ae.map((l) => l.get('cooldown'))
      if (line.key === 'cooldown' && line.values[0]?.startsWith('+') && own.every((v) => v !== undefined)) {
        own.forEach((v, k) => out[k].push({ text: `${line.label}: ${fmt(v! / 1000)}s.`, key: line.key, source: 'ae' }))
        continue
      }
      if (line.values.length > 0) hw2Text(line, 'hw2 text', line.values)
      continue
    }
    const aeSeq = ae.map((l) => total(l, m.site))
    const hw2Seq = hw2.map((l) => l.get(m.site))
    const same = aeSeq.length === hw2Seq.length && aeSeq.every((v, k) => v === hw2Seq[k])
    if (same) {
      hw2Text(line, 'hw2 kept', line.values)
      continue
    }
    // a cooldown the table made none
    if (/^cooldown$/i.test(line.label) && aeSeq.every((v) => v === undefined || v === 0)) continue
    const shown = parseShown(line.values[0])!
    // a time the table made forever (AE's -1 `ttl`: the Duplicate lasts until its hits)
    if (shown.suffix === 's' && aeSeq.every((v) => v === undefined || v < 0)) continue
    // the table made a weapon multiple or a damage per attribute flat damage
    const flat = isFlat(line.label)
    const label = flat ? flatLabel(line.label) : line.label
    aeSeq.forEach((v, k) => {
      if (v === undefined) return
      const text = flat ? fmt(v) : `${shown.sign}${fmt(Math.abs(m.to(v)), m.decimals)}${shown.suffix}`
      out[k].push({ text: `${label}: ${text}.`, key: line.key, source: 'ae' })
    })
  }
  return out
}

/** A description with a level's lines after it. */
export function withNumbers(description: string, lines: readonly string[] | undefined): string {
  if (lines === undefined || lines.length === 0) return description
  const d = description.trim()
  const end = d === '' || /[.!?]$/.test(d) ? d : `${d}.`
  return [end, ...lines].filter((s) => s !== '').join(' ')
}
