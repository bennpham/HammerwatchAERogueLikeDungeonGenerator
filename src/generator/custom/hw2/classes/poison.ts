/**
 * HW2's poison as AE's: a debuff that ticks physical damage.
 *
 * AE takes only physical, fire, ice, lightning and pure damage off health
 * (`CompositeActorBehavior.Damage`, `Player.as`). A `Damage` effect's `poison`
 * is never subtracted. AE's own poisons are buffs: `tweak/buffs/buffs.sval`
 * `Warlock_poison` lasts 2.5 s and deals `Damage physical` every 500 ms. HW2
 * turns its poison into an affliction that builds up, which AE doesn't have.
 * So every HW2 poison number dealt 0 in AE: the Shadow Tendrils floated and
 * attacked for nothing (the user, 2026-12-10).
 *
 * The user chose AE's poison at N a second, where N was HW2's number:
 *
 * - A `Damage` effect's `poison` goes. An `ApplyBuff` of the class's
 *   `hw2_poison_<N>` (`poisonEntries`) goes beside it, or in its place when it
 *   dealt nothing else. A hit with the same N refreshes the buff (AE's
 *   `ActorBuffList.Add`); different amounts run side by side.
 * - A poison read through a bind (`tendril-dmg`, `area-poison-dmg`, the
 *   dagger's `dagger-dmg__poison`) reads the buff through `<bind>__poison_buff`
 *   instead. Every level that sets the bind sets that one to the buff with its
 *   number (`poisonBinds`), so the summon bakes (summons.ts) write it in too.
 * - A poison set by an include's macro (the toxic trap's cloud, `%replace
 *   DAMAGE 11`) reads the buff from a macro of its own, `<MACRO>_POISON`, which
 *   the including unit sets beside the number (`poisonMacros`).
 *
 * Pure.
 */
import { escapeXml, parseSval, writeSvalNode } from '../../../ae/sval'
import type { SvalNode } from '../../../ae/sval'
import { MACRO } from './sites'

/** A buff's id in the class's buffs file: `hw2_poison_17`. */
export const POISON_ID = 'hw2_poison_'
/** The bind a level sets to its poison buff, beside its number. */
export const POISON_BIND_SUFFIX = '__poison_buff'
/** The macro an include reads its poison buff from, beside its number. */
export const POISON_MACRO_SUFFIX = '_POISON'
/** The tag of AE's own poisons, which the Poisoner reads (redesign.ts). */
export const POISON_TAG = 'poison'
/** AE's poison ticks every 500 ms for 2.5 s (`Warlock_poison`). */
const TICK_MS = 500
const DURATION_MS = 2500

/** The class's buffs file: `tweak/buffs/buffs_rogue.sval`. */
export function classBuffsFile(base: string): string {
  return `tweak/buffs/buffs_${base}.sval`
}

/** The buff that poisons for `n` a second, in the class's buffs file. */
export function poisonBuff(file: string, n: number): string {
  return `${file}:${POISON_ID}${n}`
}

/** What a tree or a unit poisons with. */
export interface Poisons {
  /** binds a poison was read through */
  binds: Set<string>
  /** amounts written as numbers */
  amounts: Set<number>
  /** macros a poison was read from */
  macros: Set<string>
}

export const noPoisons = (): Poisons => ({ binds: new Set(), amounts: new Set(), macros: new Set() })

export function addPoisons(into: Poisons, from: Poisons): void {
  for (const b of from.binds) into.binds.add(b)
  for (const a of from.amounts) into.amounts.add(a)
  for (const m of from.macros) into.macros.add(m)
}

/** A poison amount as a whole number a second. */
const whole = (v: string): number => Math.max(0, Math.round(Number(v)))

/** The other damage a `Damage` can deal, which keeps it. */
const DAMAGE_KEY = /^(physical|fire|ice|lightning|pure)(-bind)?$/

const scalar = (tag: string, name: string, text: string): SvalNode => ({ tag, name, text, children: [] })

/**
 * A `Damage` dict with poison, as AE's: the dicts in its place (the Damage
 * without its poison if it deals anything else, then the ApplyBuff). Null
 * when it has no poison.
 */
function poisonDict(dict: SvalNode, file: string, found: Poisons): SvalNode[] | null {
  if (dict.tag !== 'dict' || dict.children.find((c) => c.name === 'class')?.text.trim() !== 'Damage') return null
  const at = dict.children.findIndex((c) => c.name === 'poison' || c.name === 'poison-bind')
  if (at < 0) return null
  const p = dict.children[at]
  const value = p.text.trim()
  let buff: SvalNode | null
  if (p.name === 'poison-bind') {
    found.binds.add(value)
    buff = scalar('string', 'buff-bind', `${value}${POISON_BIND_SUFFIX}`)
  } else if (MACRO.test(value)) {
    found.macros.add(value)
    buff = scalar('string', 'buff', `${value}${POISON_MACRO_SUFFIX}`)
  } else {
    const n = whole(value)
    if (n > 0) found.amounts.add(n)
    buff = n > 0 ? scalar('string', 'buff', poisonBuff(file, n)) : null
  }
  const rest = dict.children.filter((_, i) => i !== at)
  const out: SvalNode[] = []
  if (rest.some((c) => DAMAGE_KEY.test(c.name ?? ''))) out.push({ ...dict, children: rest })
  if (buff !== null) out.push({ tag: 'dict', text: '', children: [scalar('string', 'class', 'ApplyBuff'), buff] })
  return out
}

/** Every poisoning `Damage` in a tree as AE's. */
export function poisonTree(root: SvalNode, file: string): Poisons {
  const found = noPoisons()
  const visit = (n: SvalNode): void => {
    n.children = n.children.flatMap((c) => poisonDict(c, file, found) ?? [c])
    n.children.forEach(visit)
  }
  visit(root)
  return found
}

/** A unit's flat script dicts (no dict inside), as `sites.ts` reads them. */
const FLAT_DICT = /<dict>((?:(?!<\/?dict\b)[\s\S])*?<string name="class">(?:(?!<\/?dict\b)[\s\S])*?)<\/dict>/g

/** Every poisoning `Damage` in a unit's text as AE's. */
export function poisonUnit(text: string, file: string): { text: string; found: Poisons } {
  const found = noPoisons()
  const out = text.replace(FLAT_DICT, (all, inner: string) => {
    const dicts = poisonDict(parseSval(`<dict>${inner}</dict>`), file, found)
    return dicts === null ? all : dicts.map((d) => writeSvalNode(d).trimEnd()).join('\n')
  })
  return { text: out, found }
}

/** `%replace DAMAGE 11` */
const REPLACE_LINE = /^(\s*)%replace\s+(\w+)\s+(\S+)\s*$/gm

/** A unit that sets a poison macro of an include (`macros`) also sets its buff. */
export function poisonMacros(text: string, macros: ReadonlySet<string>, file: string, found: Poisons): string {
  return text.replace(REPLACE_LINE, (all, indent: string, name: string, value: string) => {
    if (!macros.has(name)) return all
    const n = whole(value)
    found.amounts.add(n)
    return `${all}\n${indent}%replace ${name}${POISON_MACRO_SUFFIX} ${poisonBuff(file, n)}`
  })
}

/**
 * Each level that sets a poison bind also sets `<bind>__poison_buff` to the
 * buff with its number, beside it. The skill's base names the harmless
 * `hw2_poison_0` for a bind only a talent sets, so the buff is never unnamed.
 */
export function poisonBinds(root: SvalNode, binds: ReadonlySet<string>, file: string, found: Poisons): void {
  if (binds.size === 0) return
  const set = new Set<string>()
  const visit = (n: SvalNode): void => {
    if (n.tag === 'dict' && n.name === 'binds') {
      n.children = n.children.flatMap((c) => {
        if (c.name === undefined || !binds.has(c.name) || !/^(int|float)$/.test(c.tag)) return [c]
        const v = whole(c.text)
        if (v > 0) found.amounts.add(v)
        set.add(c.name)
        return [c, scalar('string', `${c.name}${POISON_BIND_SUFFIX}`, poisonBuff(file, v))]
      })
    }
    n.children.forEach(visit)
  }
  visit(root)
  if (set.size === 0) return
  found.amounts.add(0)
  const skill = root.children.find((c) => c.name === 'skill')
  if (skill === undefined) return
  let base = skill.children.find((c) => c.name === 'binds')
  if (base === undefined) skill.children.push((base = { tag: 'dict', name: 'binds', text: '', children: [] }))
  for (const b of [...set].sort()) {
    const name = `${b}${POISON_BIND_SUFFIX}`
    if (!base.children.some((c) => c.name === name)) base.children.push(scalar('string', name, poisonBuff(file, 0)))
  }
}

/** The poison amounts files name in the class's buffs file (`hw2_poison_<N>`). */
export function poisonAmountsIn(texts: Iterable<string>, file: string): Set<number> {
  const re = new RegExp(`${file.replace(/[./]/g, '\\$&')}:${POISON_ID}(\\d+)\\b`, 'g')
  const out = new Set<number>()
  for (const t of texts) for (const m of t.matchAll(re)) out.add(Number(m[1]))
  return out
}

/**
 * The class's poison buffs, as entries of its buffs file: each `hw2_poison_<N>`
 * ticks `round(N / 2)` physical every 500 ms for 2.5 s, as AE's
 * `Warlock_poison`. `hw2_poison_0` does nothing, for a level without poison.
 */
export function poisonEntries(amounts: ReadonlySet<number>): string {
  return [...amounts]
    .sort((a, b) => a - b)
    .map((n) => {
      if (n === 0) return `\t<dict name="${POISON_ID}0">\n\t\t<int name="duration">1</int>\n\t\t<bool name="debuff">false</bool>\n\t</dict>\n`
      const tick = Math.max(1, Math.round((n * TICK_MS) / 1000))
      return [
        `\t<dict name="${POISON_ID}${n}">`,
        `\t\t<int name="duration">${DURATION_MS}</int>`,
        '\t\t<bool name="debuff">true</bool>',
        `\t\t<array name="tags">\n\t\t\t<string>${escapeXml(POISON_TAG)}</string>\n\t\t</array>`,
        '\t\t<string name="icon">special/icons/poison.unit</string>',
        `\t\t<dict name="tick">\n\t\t\t<int name="freq">${TICK_MS}</int>`,
        `\t\t\t<dict name="effect">\n\t\t\t\t<string name="class">Damage</string>\n\t\t\t\t<int name="physical">${tick}</int>\n\t\t\t\t<bool name="can-kill">true</bool>\n\t\t\t</dict>`,
        '\t\t</dict>',
        '\t</dict>',
        ''
      ].join('\n')
    })
    .join('')
}

/** A class buffs file (`<svals>…</svals>`) with `entries` added at its end. */
export function withEntries(buffsText: string, entries: string, file: string): string {
  if (entries === '') return buffsText
  const at = buffsText.lastIndexOf('</svals>')
  if (at < 0) throw new Error(`HW2's ${file} doesn't end in </svals>`)
  return `${buffsText.slice(0, at)}${entries}${buffsText.slice(at)}`
}
