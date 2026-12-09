/**
 * The number sites of a Hammerwatch 2 skill: every flat number that would
 * reach AE as HW2 wrote it. The twin table (`balance.ts`,
 * docs/plans/hw2-classes-balance.md) gives each one AE's value, or keeps HW2's
 * with a reason; a test fails on a site it doesn't name.
 *
 * A site is a number in one of these roles:
 * - damage: `PlayerDamage` (a multiple of the weapon, which AE classes don't
 *   hold), `StatBasedDamage` (per point of an attribute, which AE classes
 *   don't have), `Damage` and `Modifiers::DamageAdd` per element;
 * - heals: `Heal`, `HPBasedHeal`;
 * - the body: `Modifiers::AttribAdd`'s health, mana and their regen;
 * - a summon's health (`hp-bind`);
 * - a skill's mana cost and cooldown.
 *
 * Everything else (multipliers, chances, radii, counts, speeds, durations) is
 * relative or AE's own scale, and stays HW2's (the table's rules 2, 3 and 6).
 *
 * A site is named by the bind it reads (`proj-damage`), or, written as a
 * constant, `<file>#<class>.<key>` with `#<n>` past the first in that file
 * (`players/ranger/units/wolf_pack.unit#StatBasedDamage.amount`). A skill's
 * mana cost and cooldown are `mana-cost` and `cooldown`.
 *
 * Pure.
 */
import { parseSval, writeSvalNode } from '../../../ae/sval'
import type { SvalNode } from '../../../ae/sval'
import { expandSvalMacros } from './macros'

// ---- the files sites live in ---------------------------------------------

const FLAT_DICT = /<dict>((?:(?!<\/?dict\b)[\s\S])*?<string name="class">(?:(?!<\/?dict\b)[\s\S])*?)<\/dict>/g

/**
 * A unit's script dicts (those naming a class, no dict inside) and its
 * `hp-bind`, as one tree. Textual: units mix XML attributes with SVAL, which
 * the tree reader doesn't keep.
 */
export function unitTree(text: string): SvalNode {
  const children: SvalNode[] = []
  for (const m of text.matchAll(FLAT_DICT)) children.push(parseSval(`<dict>${m[1]}</dict>`))
  for (const m of text.matchAll(/<string name="hp-bind">([^<]+)<\/string>/g)) children.push({ tag: 'string', name: 'hp-bind', text: m[1], children: [] })
  return { tag: 'dict', text: '', children }
}

/** A unit's script dicts, rewritten in its text by `edit` (in the order `unitTree` reads them); null keeps one as it is. */
export function editUnitDicts(text: string, edit: (dict: SvalNode) => SvalNode | null): string {
  return text.replace(FLAT_DICT, (all, inner: string) => {
    const out = edit(parseSval(`<dict>${inner}</dict>`))
    return out === null ? all : writeSvalNode(out).trimEnd()
  })
}

const LOADER = /<loader[^>]*>[^<]*<\/loader>/

/**
 * A shared file (a class's buffs, its floating actions) as one expanded tree,
 * without its `<loader>` line; `write` turns it back into the file.
 */
export function sharedFile(text: string): { tree: SvalNode; write: (tree: SvalNode) => string } {
  const loader = LOADER.exec(text)?.[0]
  const body = expandSvalMacros(text.replace(LOADER, ''))
  const whole = /^\s*<svals>/.test(body)
  const tree = parseSval(whole ? body : `<svals>${body}</svals>`)
  const write = (t: SvalNode): string => {
    const out = whole ? writeSvalNode(t) : t.children.map((c) => writeSvalNode(c)).join('')
    return loader === undefined ? out : `${loader}\n${out}`
  }
  return { tree, write }
}

/** The list of a shared file's tree: an action file's `<array>`, else the file itself. */
export function entryList(file: SvalNode): SvalNode {
  return file.children.find((c) => c.tag === 'array' && c.name === undefined) ?? file
}

/** A buff's dict name, an action's `id`. */
export function entryName(entry: SvalNode): string | undefined {
  return entry.name ?? entry.children.find((k) => k.name === 'id')?.text.trim()
}

export function entryOf(file: SvalNode, name: string): SvalNode | undefined {
  return entryList(file).children.find((c) => entryName(c) === name)
}

// ---- sites ---------------------------------------------------------------

export type SiteRole = 'weapon' | 'stat' | 'damage' | 'heal' | 'body' | 'health' | 'mana' | 'cooldown'

const ELEMENTS = ['physical', 'fire', 'ice', 'lightning', 'poison', 'pure']

/** By script class: its keys that hold a site, and their role. */
const ROLE_KEYS: Readonly<Record<string, Readonly<Record<string, SiteRole>>>> = {
  PlayerDamage: { mul: 'weapon' },
  StatBasedDamage: { amount: 'stat' },
  Damage: Object.fromEntries(ELEMENTS.map((e) => [e, 'damage' as const])),
  'Modifiers::DamageAdd': Object.fromEntries(ELEMENTS.map((e) => [e, 'damage' as const])),
  Heal: { heal: 'heal' },
  HPBasedHeal: { heal: 'heal' },
  'Modifiers::AttribAdd': { health: 'body', mana: 'body', 'health-regen': 'body', 'mana-regen': 'body' }
}

/** The role a class's key holds, as itself or through its bind. */
export function roleOf(cls: string | undefined, key: string | undefined): SiteRole | undefined {
  if (cls === undefined || key === undefined) return undefined
  return ROLE_KEYS[cls]?.[key.replace(/-bind$/, '')]
}

export interface NumberSite {
  id: string
  role: SiteRole
  /**
   * HW2's values, as written (`14`, a vector `0.5 4.0`): a constant's one
   * value, or a bind's per chain level (`skill`, `rank 1`, `<talent> 2`)
   */
  values: Array<{ at: string; value: string }>
}

function get(node: SvalNode, name: string): SvalNode | undefined {
  return node.children.find((c) => c.name === name)
}

function classOf(node: SvalNode): string | undefined {
  return node.tag === 'dict' ? get(node, 'class')?.text.trim() : undefined
}

/** A number, or a vector of them (Incanter's Flow regen per stack: `ivec2 0.5 4.0`). */
export const isNumeric = (n: SvalNode): boolean => /^(int|float|i?vec[234])$/.test(n.tag)

/** Where a skill tree sets binds: its base, each rank, each talent and its levels. */
export function bindLevels(root: SvalNode): Array<{ at: string; binds: SvalNode }> {
  const out: Array<{ at: string; binds: SvalNode }> = []
  const own = (dict: SvalNode | undefined, at: string): void => {
    const b = dict === undefined ? undefined : get(dict, 'binds')
    if (b !== undefined) out.push({ at, binds: b })
  }
  own(get(root, 'skill'), 'skill')
  ;(get(root, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict').forEach((u, i) => own(u, `rank ${i + 1}`))
  for (const t of get(root, 'modifier-skills')?.children ?? []) {
    if (t.tag !== 'dict') continue
    const id = get(t, 'id')?.text.trim() ?? '?'
    own(get(t, 'skill'), `${id} 1`)
    ;(get(t, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict').forEach((u, i) => own(u, `${id} ${i + 2}`))
  }
  return out
}

/**
 * The role a dict's key holds. A `Modifiers::CustomStat` adds to a stat by
 * name, which a damage bind can read (HW2's grenade: `physical-bind
 * grenade_damage`; AE's `FetchData` falls back to custom stats, as HW2's
 * does): its `add` holds the role that stat is read in (`reads`).
 */
export function keyRole(dict: SvalNode, key: string | undefined, reads: ReadonlyMap<string, SiteRole>): SiteRole | undefined {
  const cls = classOf(dict)
  if (cls === 'Modifiers::CustomStat' && key?.replace(/-bind$/, '') === 'add') {
    const name = get(dict, 'name')?.text.trim()
    return name === undefined ? undefined : reads.get(name)
  }
  if (key === 'hp-bind') return 'health'
  return roleOf(cls, key)
}

/** The bind names a tree reads in a site's role, by name (`reads` so far, for custom stats). */
function roleBinds(tree: SvalNode, into: Map<string, SiteRole>): void {
  const visit = (n: SvalNode): void => {
    for (const c of n.children) {
      if (c.name?.endsWith('-bind') === true && c.tag === 'string') {
        const role = keyRole(n, c.name, into)
        if (role !== undefined) into.set(c.text.trim(), role)
      }
      visit(c)
    }
  }
  visit(tree)
}

/** A macro parameter in place of a number: `<int name="poison">DAMAGE</int>`, set by `%replace DAMAGE 35`. */
export const MACRO = /^[A-Z][A-Z0-9_]*$/

/**
 * Every number a tree holds, with its id under `file`: `<file>#<class>.<key>`
 * in a script dict, `<file>#<key>` outside one, `#<n>` past the first of that
 * name (counted in `seen`, shared across one unit's dicts). Macro parameters
 * aren't numbers. The table names constants by these ids, and the translator
 * finds them by them.
 */
export function forEachConstant(tree: SvalNode, file: string, visit: (id: string, dict: SvalNode, node: SvalNode) => void, seen = new Map<string, number>()): void {
  const walk = (n: SvalNode): void => {
    const cls = classOf(n)
    for (const c of n.children) {
      if (c.name !== undefined && isNumeric(c) && !MACRO.test(c.text.trim())) {
        const base = cls === undefined ? `${file}#${c.name}` : `${file}#${cls}.${c.name}`
        const k = (seen.get(base) ?? 0) + 1
        seen.set(base, k)
        visit(k === 1 ? base : `${base}#${k}`, n, c)
      }
      walk(c)
    }
  }
  walk(tree)
}

/**
 * The constants a tree holds in a site's role, named under `file`. A macro
 * parameter in their place isn't one: its role is noted in `macros`, and the
 * site is each `%replace` that sets it.
 */
function roleConstants(tree: SvalNode, file: string, into: NumberSite[], macros: Map<string, SiteRole>, reads: ReadonlyMap<string, SiteRole>): void {
  const macro = (n: SvalNode): void => {
    for (const c of n.children) {
      const role = isNumeric(c) && MACRO.test(c.text.trim()) ? keyRole(n, c.name, reads) : undefined
      if (role !== undefined) macros.set(c.text.trim(), role)
      macro(c)
    }
  }
  macro(tree)
  forEachConstant(tree, file, (id, dict, node) => {
    const role = keyRole(dict, node.name, reads)
    if (role !== undefined) into.push({ id, role, values: [{ at: file, value: node.text.trim() }] })
  })
}

/** The skill's own mana cost and cooldown, at its base and each rank. */
function costSites(root: SvalNode): NumberSite[] {
  const out: NumberSite[] = []
  for (const key of ['mana-cost', 'cooldown'] as const) {
    const values: NumberSite['values'] = []
    const at = (dict: SvalNode | undefined, where: string): void => {
      const n = dict === undefined ? undefined : get(dict, key)
      if (n !== undefined && isNumeric(n)) values.push({ at: where, value: n.text.trim() })
    }
    at(get(root, 'skill'), 'skill')
    ;(get(root, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict').forEach((u, i) => at(u, `rank ${i + 1}`))
    if (values.length > 0) out.push({ id: key, role: key === 'mana-cost' ? 'mana' : 'cooldown', values })
  }
  return out
}

/** One unit or buff a skill fires: its script dicts as a tree, and the `%replace` lines a unit sets an include's macros with. */
export interface SiteSource {
  file: string
  tree: SvalNode
  replaces?: ReadonlyArray<{ name: string; value: string }>
}

/** `%replace DAMAGE 35` lines, in order. */
export function replacesOf(text: string): Array<{ name: string; value: string }> {
  return [...text.matchAll(/^%replace\s+(\w+)\s+(\S+)/gm)].map((m) => ({ name: m[1], value: m[2] }))
}

/**
 * A skill's sites: its own (`root`, a stripped tree), and those of the units
 * and buffs it fires (`others`).
 */
export function numberSites(stem: string, root: SvalNode, others: readonly SiteSource[]): NumberSite[] {
  const binds = new Map<string, SiteRole>()
  // twice: a custom stat's add is found once the bind reading its stat is
  for (let pass = 0; pass < 2; pass++) {
    roleBinds(root, binds)
    for (const o of others) roleBinds(o.tree, binds)
  }
  const out: NumberSite[] = costSites(root)
  const levels = bindLevels(root)
  for (const [name, role] of [...binds].sort((a, b) => a[0].localeCompare(b[0]))) {
    const values: NumberSite['values'] = []
    for (const l of levels) {
      const v = get(l.binds, name)
      if (v !== undefined && isNumeric(v)) values.push({ at: l.at, value: v.text.trim() })
    }
    if (values.length > 0) out.push({ id: name, role, values })
  }
  const macros = new Map<string, SiteRole>()
  roleConstants(root, stem, out, macros, binds)
  for (const o of others) roleConstants(o.tree, o.file, out, macros, binds)
  for (const o of others) {
    for (const r of o.replaces ?? []) {
      const role = macros.get(r.name)
      if (role !== undefined) out.push({ id: `${o.file}#${r.name}`, role, values: [{ at: o.file, value: r.value }] })
    }
  }
  return out
}
