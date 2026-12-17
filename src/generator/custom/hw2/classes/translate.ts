/**
 * One Hammerwatch 2 skill file (or a unit it fires) rewritten for AE. Pure:
 * text in, text out. What changes, and why:
 *
 * - **Numbers are AE's.** Every flat number (`sites.ts`) takes the twin
 *   table's value (`table.ts`), tuned against the AE skill in the same role
 *   (Arcane Bolt ← Fireball). HW2's `PlayerDamage` (a multiple of the weapon in
 *   hand; AE classes hold none) and `StatBasedDamage` (per point of an
 *   attribute or level; AE's reads only `str`/`dex`/`int` amounts) become AE's
 *   `Damage`, per element of the weapon or the damage's type. A skill's ranks
 *   are folded into (or copied out to) the table's level count.
 * - **Gone: stamina, attributes, elemental resistance** (`stripUnsupported`).
 * - **The shop.** HW2 buys skills with skill points by tier; AE's shop sells by
 *   gold in columns (`off1`–`off5`, `def1`–`def4`). A bought skill, each talent
 *   (modifier skill) and each talent level gets `category`, `cost` and `lvl`.
 *   A skill's own ranks become one talent, `<id>_rank`, as AE's own skills sell
 *   theirs (`wiz_fireball_damage`): the shop reads a starting skill's own ranks
 *   one level off.
 * - **Talents that block each other** (HW2's `blocked-by-skills`, which AE never
 *   enforces): the build's `drop` list chooses; otherwise the first in file order
 *   stays.
 * - **Text**: HW2's language keys become its English text; AE has neither the
 *   keys nor HW2's `%c-highlight%` colour codes. HW2's `description-params`
 *   tables, which AE doesn't read, become lines after each level's text, in
 *   AE's numbers (`numbers.ts`).
 * - **The wizard's element** follows the weapon in HW2
 *   (`Projectile::PlayerWizardVisual`); here the build fixes it: the unit's
 *   default scene is that element's, and its hit effect plays from that
 *   element's bind.
 */
import { parseSval, writeSvalNode } from '../../../ae/sval'
import type { SvalNode } from '../../../ae/sval'
import { expandSvalMacros } from './macros'
import { MACRO, editUnitDicts, entryList, entryName, forEachConstant, isNumeric, sharedFile } from './sites'
import { AE_TALENT_PRICES } from './shop'
import { cumulativeNumbers, numberLines, paramLines, withNumbers } from './numbers'
import type { ShownLine } from './numbers'
import { HW2_AE_DESCS, HW2_MISSING_DESCS, HW2_TALENT_NUMBERS } from './text'
import type { Price } from './shop'
import { isKeep } from './table'
import type { ClassBalance, Num, SkillBalance } from './table'
import type { Hw2SkillTweak, WeaponElements } from './variants'
import { POISON_BIND_SUFFIX, poisonBinds, poisonTree, poisonUnit } from './poison'
import type { Poisons } from './poison'

export type Hand = 'main' | 'off'

/** The class's weapon elements by hand, the main hand in the build's element. */
export type Elements = Readonly<Record<Hand, WeaponElements>>

/** The table's constants for the class, and where each one written is noted. */
export interface ConstantContext {
  constants: ClassBalance['constants']
  /** filled in: the constant ids written (or kept) */
  applied: Set<string>
}

/** HW2's English text by key (no leading dot). */
export type Hw2Lang = ReadonlyMap<string, string>

const TIER_LEVEL: Readonly<Record<string, number>> = { apprentice: 1, adept: 2, expert: 3, master: 4 }

export type ShopColumn = 'off' | 'def'
/** The highest level of a shop column AE sells (off5, def5). */
const COLUMN_TOP = 5

// ---- tree helpers --------------------------------------------------------

function get(node: SvalNode, name: string): SvalNode | undefined {
  return node.children.find((c) => c.name === name)
}

function textOf(node: SvalNode, name: string): string | undefined {
  return get(node, name)?.text.trim()
}

function scalar(tag: string, name: string | undefined, text: string): SvalNode {
  const n: SvalNode = { tag, text, children: [] }
  if (name !== undefined) n.name = name
  return n
}

function container(tag: 'dict' | 'array', name: string | undefined, children: SvalNode[]): SvalNode {
  const n: SvalNode = { tag, text: '', children }
  if (name !== undefined) n.name = name
  return n
}

function clone(node: SvalNode): SvalNode {
  return { ...node, children: node.children.map(clone) }
}

function remove(node: SvalNode, name: string): void {
  node.children = node.children.filter((c) => c.name !== name)
}

/** Sets a dict's scalar, in place when it's there, else after `after` (or first). */
function put(node: SvalNode, value: SvalNode, after?: string): void {
  const at = node.children.findIndex((c) => c.name === value.name)
  if (at >= 0) {
    node.children[at] = value
    return
  }
  const prev = after === undefined ? -1 : node.children.findIndex((c) => c.name === after)
  node.children.splice(prev + 1, 0, value)
}

function walk(node: SvalNode, visit: (n: SvalNode) => void): void {
  visit(node)
  for (const c of node.children) walk(c, visit)
}

function classOf(node: SvalNode): string | undefined {
  return node.tag === 'dict' ? textOf(node, 'class') : undefined
}

// ---- damage --------------------------------------------------------------

/** The bind an extra element of a two-element weapon reads (the warlock's dagger). */
export function elementBind(bind: string, index: number, element: string): string {
  return index === 0 ? bind : `${bind}__${element}`
}

/** A total split by the weapon's shares, rounded; the last takes what's left (9 → 5 physical, 4 poison). */
export function splitDamage(total: number, weapon: WeaponElements): number[] {
  const whole = Math.round(total)
  if (weapon.length <= 1) return [whole]
  const out = weapon.map((w) => Math.round(total * w.share))
  out[out.length - 1] = whole - out.slice(0, -1).reduce((a, b) => a + b, 0)
  return out
}

/** The elements of the weapon in a hand; an empty off hand (the paladin's) deals the main hand's. */
function weaponIn(elements: Elements, hand: Hand): WeaponElements {
  return elements[hand].length > 0 ? elements[hand] : elements.main
}

/**
 * A `PlayerDamage` dict as AE's `Damage`: one `<element>-bind` per element of
 * the weapon in hand, reading the bind the table sets (split by
 * `writeSite`), or a constant (the table's total, written in by
 * `applyConstants`) split by the weapon's shares. Records the bind and hand.
 */
function playerToDamage(dict: SvalNode, elements: Elements, weaponBinds: Map<string, Hand>): void {
  const hand: Hand = textOf(dict, 'off-hand') === 'true' || textOf(dict, 'off-hand') === 't' ? 'off' : 'main'
  const weapon = weaponIn(elements, hand)
  const bind = textOf(dict, 'mul-bind')
  const kept = dict.children.filter((c) => !['class', 'off-hand', 'mul-bind', 'mul'].includes(c.name ?? ''))
  const out: SvalNode[] = [scalar('string', 'class', 'Damage')]
  if (bind !== undefined) {
    weapon.forEach((w, i) => out.push(scalar('string', `${w.element}-bind`, elementBind(bind, i, w.element))))
    weaponBinds.set(bind, hand)
  } else {
    const parts = splitDamage(Number(textOf(dict, 'mul') ?? '0'), weapon)
    weapon.forEach((w, i) => out.push(scalar('int', w.element, String(parts[i]))))
  }
  dict.children = [...out, ...kept]
}

/**
 * HW2's `StatBasedDamage` (an amount per point of strength, dexterity,
 * intelligence, level, armor or current mana) as AE's `Damage` of its type:
 * AE's own reads only `str`/`dex`/`int` amounts, and AE classes have none, so
 * HW2's spectral wolves dealt nothing (2026-11-30). The amount, a bind or a
 * constant (or a macro an including unit sets), is the table's flat number.
 */
function statToDamage(dict: SvalNode): void {
  const type = textOf(dict, 'type') ?? 'physical'
  const bind = textOf(dict, 'amount-bind')
  const amount = textOf(dict, 'amount') ?? '0'
  const kept = dict.children.filter((c) => !['class', 'type', 'stat', 'stat-bind', 'amount', 'amount-bind'].includes(c.name ?? ''))
  const out: SvalNode[] = [scalar('string', 'class', 'Damage')]
  if (bind !== undefined) out.push(scalar('string', `${type}-bind`, bind))
  else out.push(scalar('int', type, MACRO.test(amount) ? amount : String(Math.round(Number(amount)))))
  dict.children = [...out, ...kept]
}

/** Every `PlayerDamage` and `StatBasedDamage` in a tree as AE's `Damage`. */
function toDamage(root: SvalNode, elements: Elements, weaponBinds: Map<string, Hand>): void {
  walk(root, (n) => {
    if (classOf(n) === 'PlayerDamage') playerToDamage(n, elements, weaponBinds)
    else if (classOf(n) === 'StatBasedDamage') statToDamage(n)
  })
}

/** A node set to a table value: a whole number in an `int`, else a `float`; a vector of fractions is a `vec2`. */
function setValue(node: SvalNode, v: Num): void {
  node.text = String(v)
  if (typeof v === 'string') {
    if (/^ivec/.test(node.tag) && v.includes('.')) node.tag = node.tag.slice(1)
  } else if (node.tag === 'int' && !Number.isInteger(v)) node.tag = 'float'
}

function valueNode(name: string, v: Num, like?: SvalNode): SvalNode {
  const n = scalar(like?.tag ?? (typeof v === 'string' ? 'vec2' : Number.isInteger(v) ? 'int' : 'float'), name, '')
  setValue(n, v)
  return n
}

/**
 * The table's constants written into a tree read as `file` (ids as
 * `sites.ts` names them; `seen` is shared across one unit's dicts).
 */
function applyConstants(tree: SvalNode, file: string, ctx: ConstantContext, seen?: Map<string, number>): void {
  forEachConstant(
    tree,
    file,
    (id, _dict, node) => {
      const v = ctx.constants[id]
      if (v === undefined) return
      ctx.applied.add(id)
      if (!isKeep(v)) setValue(node, v)
    },
    seen
  )
}

const ATTRIBUTES = new Set(['str', 'dex', 'int'])
const ELEMENTS = new Set(['fire', 'ice', 'lightning', 'poison'])
const bare = (name: string | undefined): string => (name ?? '').replace(/-bind$/, '')
const isAttributeKey = (name: string | undefined): boolean => ATTRIBUTES.has(bare(name))
/** `fire`, `ice-bind`: an element's resistance, in an `ArmorAdd` */
const isResistanceKey = (name: string | undefined): boolean => ELEMENTS.has(bare(name))
/** `ice-penetration`, `poison-penetration-bind`: penetrating an element's resistance */
const isPenetrationKey = (name: string | undefined): boolean => /^(fire|ice|lightning|poison)-penetration$/.test(bare(name))

/** A `ConvertStat` end AE has no use for: an attribute, a resistance or its penetration, or stamina. */
function unsupportedStat(stat: string | undefined): boolean {
  const s = (stat ?? '').toLowerCase()
  return ATTRIBUTES.has(s) || s.includes('%%') || s.includes('resistance') || s.includes('stamina')
}

/** The keys a modifier class loses: attributes, elemental resistance and its penetration. */
const UNSUPPORTED_KEYS: Readonly<Record<string, (name: string | undefined) => boolean>> = {
  'Modifiers::StatAdd': isAttributeKey,
  'Modifiers::ArmorAdd': isResistanceKey,
  'Modifiers::ArmorPenetration': isPenetrationKey
}

/** A modifier's keys that only say how it applies, not what it gives. */
const MODIFIER_FRAME = new Set(['class', 'target-self', 'chance', 'description'])

/**
 * Whether a modifier goes whole: one of AE's unsupported stats (the user,
 * 2026-12-08: no strength, dexterity or intelligence, no elemental resistance;
 * AE has no stamina either). A `StatAdd`, `ArmorAdd` or `ArmorPenetration`
 * loses those keys and goes when nothing else is left; a `ConvertStat` from or
 * to one goes. The binds the removed keys read are noted in `dropped`.
 */
function unsupported(dict: SvalNode, dropped: Set<string>): boolean {
  const cls = classOf(dict)
  if (cls === 'Modifiers::ConvertStat') {
    if (!unsupportedStat(textOf(dict, 'from')) && !unsupportedStat(textOf(dict, 'to'))) return false
    for (const c of dict.children) if (c.name?.endsWith('-bind') === true) dropped.add(c.text.trim())
    return true
  }
  const goes = cls === undefined ? undefined : UNSUPPORTED_KEYS[cls]
  if (goes === undefined) return false
  for (const c of dict.children) if (goes(c.name) && c.name!.endsWith('-bind')) dropped.add(c.text.trim())
  dict.children = dict.children.filter((c) => !goes(c.name))
  return !dict.children.some((c) => c.name !== undefined && !MODIFIER_FRAME.has(c.name))
}

/** Every `*-bind` value read anywhere in a tree. */
function boundNames(root: SvalNode): Set<string> {
  const out = new Set<string>()
  walk(root, (n) => {
    for (const c of n.children) if (c.name?.endsWith('-bind') === true && c.tag === 'string') out.add(c.text.trim())
  })
  return out
}

/** Any stamina setting: `stamina-cost`, `charge-stamina-cost`, `curr-stamina-percent` (AE has no stamina). */
const STAMINA_KEY = /stamina/
/** A SkillCost's keys that say which skill it changes, not what it costs. */
const COST_TARGET = new Set(['class', 'skill-id', 'skill-type', 'skill-tags', 'description', 'cond-target-self', 'conditional'])
/** Effects that do nothing in AE: stamina, and HW2's debug logging. */
const DROPPED_EFFECTS = new Set(['GivePercentageStamina', 'DebugLog'])

/**
 * Modifiers that only give a value: one left with none (its stamina or
 * attribute keys gone) does nothing. In the Flow's stamina regen per stack.
 */
const VALUE_MODIFIERS = new Set(['Modifiers::AttribAdd', 'Modifiers::SkillDamageLeeching', 'Modifiers::DamageLeeching', 'Modifiers::SpeedAdd'])

/**
 * Modifiers and effects that only carry others, by the list they carry: one
 * whose list was emptied does nothing (Wild Strength's strength per Barkskin
 * stack, Energy Surge's stamina on a crit).
 */
const WRAPPERS: Readonly<Record<string, string>> = {
  'Modifiers::InjectModifiersIntoStack': 'modifiers',
  'Modifiers::TriggerEffect': 'effects',
  'Modifiers::SkillTriggerEffect': 'effects',
  'Modifiers::TimedTriggerEffect': 'effects',
  'Modifiers::QuantityTriggerEffect': 'effects'
}

/**
 * A `SkillCost` that trades a skill's cost for stamina (Ravenous Claws: mana
 * ×0, stamina instead). Without the stamina it would make the skill free, so
 * it goes whole.
 */
function staminaTrade(dict: SvalNode): boolean {
  if (classOf(dict) !== 'Modifiers::SkillCost') return false
  if (!dict.children.some((c) => c.name !== undefined && STAMINA_KEY.test(c.name))) return false
  return dict.children.some((c) => c.name !== undefined && /-mul$/.test(c.name) && !STAMINA_KEY.test(c.name) && Number(c.text.trim()) === 0)
}

/** A dict whose `conditional` tests `stamina`. */
function testsStamina(node: SvalNode | undefined): boolean {
  if (node?.tag !== 'dict') return false
  const cond = get(node, 'conditional')
  return cond !== undefined && cond.children.some((c) => c.text.trim() === 'stamina')
}

/**
 * Whatever is gated on stamina goes: a modifier or effect whose own
 * `conditional` tests it, or a list led by such a condition. HW2's Haste ends
 * itself through one (`stamina lt 0.05`: a `TimedTriggerEffect` takes the
 * stack away), and AE, with no stamina, finds it always true, so Haste ended
 * as it began (2026-12-10). A list left empty goes when unnamed (a modifier's
 * condition-and-modifier pair); a named one (`effects`) empties, and takes
 * its wrapper with it.
 */
function dropStaminaGated(node: SvalNode): void {
  if (node.tag !== 'array') return
  const first = node.children.find((k) => k.tag !== 'null')
  // a condition leading the list gates all of it
  if (first !== undefined && classOf(first) === undefined && testsStamina(first)) {
    node.children = []
    return
  }
  node.children = node.children.filter((c) => !(classOf(c) !== undefined && testsStamina(c)))
}

/** An unnamed list in a list, left empty: a condition-and-modifier pair whose modifier went. */
const emptyPair = (parent: SvalNode, c: SvalNode): boolean =>
  parent.tag === 'array' && c.tag === 'array' && c.name === undefined && !c.children.some((k) => k.tag !== 'null')

/**
 * The regen stats AE gives every class none of, as its `AttribAdd` names them:
 * health. Mana regen isn't 0 (the thief's 1 a second), so a share of it works.
 */
const REGEN_STATS: Readonly<Record<string, string>> = { HealthRegen: 'health-regen' }

/**
 * A regen grown by a share of itself (`ConvertStat` HealthRegen → HealthRegen,
 * `add`: Natural Mending's +100/150/200%) gives nothing in AE, where every
 * class's base health regen is 0: the ranger healed nothing (2026-12-10). It
 * becomes a flat `AttribAdd` of the regen, HW2's share as the number until
 * the twin table's constant sets AE's.
 */
function flatRegen(node: SvalNode): void {
  for (const c of node.children) {
    if (classOf(c) === 'Modifiers::ConvertStat') {
      const from = textOf(c, 'from')
      const stat = from === undefined ? undefined : REGEN_STATS[from]
      if (stat !== undefined && textOf(c, 'to') === from && textOf(c, 'add') === 'true') {
        const bind = get(c, 'mul-bind')
        const value = bind !== undefined ? scalar('string', `${stat}-bind`, bind.text) : scalar('float', stat, get(c, 'mul')?.text.trim() ?? '1')
        c.children = [scalar('string', 'class', 'Modifiers::AttribAdd'), value]
        continue
      }
    }
    flatRegen(c)
  }
}

/** Post-order: children first, so a wrapper sees its list as it ends up. */
function strip(node: SvalNode, dropped: Set<string>): void {
  dropStaminaGated(node)
  // before its own stamina keys go, which tell it apart
  node.children = node.children.filter((c) => !staminaTrade(c))
  for (const c of node.children) strip(c, dropped)
  node.children = node.children.filter((c) => {
    if (c.name !== undefined && STAMINA_KEY.test(c.name)) return false
    if (emptyPair(node, c)) return false
    const cls = classOf(c)
    if (cls === undefined) return true
    if (DROPPED_EFFECTS.has(cls) || unsupported(c, dropped)) return false
    // a skill cost left with no cost (the warlock's orb item cost stamina only)
    if (cls === 'Modifiers::SkillCost' && !c.children.some((k) => k.name !== undefined && !COST_TARGET.has(k.name))) return false
    if (VALUE_MODIFIERS.has(cls) && !c.children.some((k) => k.name !== undefined && !MODIFIER_FRAME.has(k.name) && !COST_TARGET.has(k.name))) return false
    const list = WRAPPERS[cls]
    if (list !== undefined) {
      const l = get(c, list)
      if (l !== undefined && !l.children.some((k) => k.tag !== 'null')) return false
    }
    return true
  })
}

/**
 * Takes out what AE doesn't support from a skill or buff file's tree, in
 * place: stamina (AE has none), and attributes, elemental resistance and its
 * penetration (`unsupported`); then what's left carrying or giving nothing.
 * Returns the dead binds: read before, by what went, and by nothing now, so a
 * level that only sets those does nothing.
 */
export function stripUnsupported(root: SvalNode): Set<string> {
  const before = boundNames(root)
  flatRegen(root)
  strip(root, new Set())
  const after = boundNames(root)
  return new Set([...before].filter((b) => !after.has(b)))
}

/** What a skill, talent or level holds that does something, rather than describe or price it. */
const INERT = new Set(['skill-cost', 'category', 'cost', 'lvl', 'name', 'description', 'icon', 'id', 'tier', 'starting-level', 'tags', 'type', 'class', 'blocked-by-skills', 'required-skills', 'id-active'])

/**
 * Whether a skill dict, talent skill or level does anything in AE: any setting
 * but its text, price and class, a modifier, or a bind other than the dead ones
 * (read only by attribute bonuses that went).
 */
function effective(node: SvalNode, dead: ReadonlySet<string>): boolean {
  for (const c of node.children) {
    if (c.name !== undefined && INERT.has(c.name)) continue
    // HW2 pads a modifier list per level with nulls
    if (c.tag === 'null') continue
    if (c.name === 'binds') {
      // a talent's poison default (poison.ts) isn't the skill doing anything
      if (c.children.some((b) => b.name === undefined || (!dead.has(b.name) && !b.name.endsWith(POISON_BIND_SUFFIX)))) return true
      continue
    }
    if (c.name === 'modifiers' || (c.name === undefined && c.tag === 'array')) {
      if (effective(c, dead)) return true
      continue
    }
    return true
  }
  return false
}

// ---- the table's levels ----------------------------------------------------

/** `b` over `a`: its keys win, a `binds` dict merged key by key. */
function mergeLevel(a: SvalNode, b: SvalNode): SvalNode {
  const out = clone(a)
  for (const c of b.children) {
    const at = c.name === undefined ? -1 : out.children.findIndex((k) => k.name === c.name)
    if (at < 0) out.children.push(clone(c))
    else if (c.name === 'binds' && c.tag === 'dict' && out.children[at].tag === 'dict') out.children[at] = mergeLevel(out.children[at], c)
    else out.children[at] = clone(c)
  }
  return out
}

/**
 * A skill's ranks as `n` levels, each whole (every rank before it merged in,
 * so a level reads the same whether AE stacks upgrades or replaces them).
 * HW2's ranks spread evenly over them: its ranks 1–5 onto 3 levels are 2, 4
 * and 5; past HW2's last rank, a level is a copy of it (the table sets its
 * numbers).
 */
function reshapeRanks(root: SvalNode, n: number): void {
  const upgrades = get(root, 'upgrades')
  const ranks = (upgrades?.children ?? []).filter((u) => u.tag === 'dict')
  const m = ranks.length
  const whole: SvalNode[] = []
  ranks.forEach((r, i) => whole.push(i === 0 ? clone(r) : mergeLevel(whole[i - 1], r)))
  const out: SvalNode[] = []
  for (let i = 1; i <= n; i++) out.push(m === 0 ? container('dict', undefined, []) : clone(whole[Math.ceil((i * m) / n) - 1]))
  if (upgrades !== undefined) upgrades.children = out
  else if (out.length > 0) put(root, container('array', 'upgrades', out), 'skill')
}

/** The binds a site writes: itself, or one per element of a weapon bind past the first. */
function siteNames(site: string, weaponBinds: ReadonlyMap<string, Hand>, elements: Elements): string[] {
  const hand = weaponBinds.get(site)
  if (hand === undefined) return [site]
  return weaponIn(elements, hand).map((w, i) => elementBind(site, i, w.element))
}

/** A level dict's site set: `mana-cost` and `cooldown` on it, any other in its `binds` (a weapon bind split by its shares). */
function writeSite(level: SvalNode, site: string, v: Num, weaponBinds: ReadonlyMap<string, Hand>, elements: Elements): void {
  if (site === 'mana-cost' || site === 'cooldown') {
    const old = get(level, site)
    put(level, valueNode(site, v, old?.tag === 'float' ? old : undefined))
    return
  }
  let binds = get(level, 'binds')
  if (binds === undefined) level.children.push((binds = container('dict', 'binds', [])))
  const names = siteNames(site, weaponBinds, elements)
  const hand = weaponBinds.get(site)
  const parts = hand === undefined || typeof v === 'string' ? [v] : splitDamage(v, weaponIn(elements, hand))
  const like = get(binds, site)
  names.forEach((name, i) => put(binds, valueNode(name, parts[i], like), i === 0 ? undefined : names[i - 1]))
}

/**
 * A custom stat fed by a weapon bind, split like it: the warlock's dagger adds
 * `dagger-dmg` to the stat `proj-damage`, which its soul projectiles deal as
 * `physical-bind proj-damage` and `poison-bind proj-damage__poison`. So the
 * stat gets a copy per element past the first, fed by that element's bind.
 */
function splitCustomStats(root: SvalNode, weaponBinds: ReadonlyMap<string, Hand>, elements: Elements): void {
  walk(root, (n) => {
    if (n.tag !== 'array') return
    const out: SvalNode[] = []
    for (const c of n.children) {
      out.push(c)
      const bind = classOf(c) === 'Modifiers::CustomStat' ? textOf(c, 'add-bind') : undefined
      const hand = bind === undefined ? undefined : weaponBinds.get(bind)
      const name = textOf(c, 'name')
      if (bind === undefined || hand === undefined || name === undefined) continue
      weaponIn(elements, hand).forEach((w, i) => {
        if (i === 0) return
        const copy = clone(c)
        put(copy, scalar('string', 'name', elementBind(name, i, w.element)))
        put(copy, scalar('string', 'add-bind', elementBind(bind, i, w.element)))
        out.push(copy)
      })
    }
    n.children = out
  })
}

/** A level dict without a site: it reads the base's. */
function clearSite(level: SvalNode, site: string, weaponBinds: ReadonlyMap<string, Hand>, elements: Elements): void {
  if (site === 'mana-cost' || site === 'cooldown') return remove(level, site)
  const binds = get(level, 'binds')
  if (binds !== undefined) for (const name of siteNames(site, weaponBinds, elements)) remove(binds, name)
}

/**
 * The table's row written into a skill: its own sites at its base and each
 * level (one value: the base alone), its talents' at each of theirs. A skill
 * with no row keeps HW2's numbers (`hw2SkillSites` lists them).
 */
function applyRow(root: SvalNode, row: SkillBalance, weaponBinds: ReadonlyMap<string, Hand>, elements: Elements): void {
  if (row.levels !== undefined) reshapeRanks(root, row.levels)
  const skill = get(root, 'skill')
  const ranks = (get(root, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict')
  for (const [site, value] of Object.entries(row.skill ?? {})) {
    if (isKeep(value)) continue
    if (skill !== undefined) writeSite(skill, site, value[0], weaponBinds, elements)
    ranks.forEach((r, i) => {
      if (value.length > 1) writeSite(r, site, value[Math.min(i + 1, value.length - 1)], weaponBinds, elements)
      else clearSite(r, site, weaponBinds, elements)
    })
  }
  for (const t of get(root, 'modifier-skills')?.children ?? []) {
    const own = row.talents?.[textOf(t, 'id') ?? '']
    if (own === undefined) continue
    const levels = [get(t, 'skill'), ...(get(t, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict')].filter((l): l is SvalNode => l !== undefined)
    for (const [site, value] of Object.entries(own)) {
      if (isKeep(value)) continue
      levels.forEach((l, k) => writeSite(l, site, value[Math.min(k, value.length - 1)], weaponBinds, elements))
    }
  }
}

// ---- text ----------------------------------------------------------------

/** HW2 markup AE doesn't draw: `%c-highlight%Frost Nova\d`. */
export function plainText(s: string): string {
  return s.replace(/%c-[\w-]+%/g, '').replace(/\\d/g, '').trim()
}

function literal(key: string | undefined, lang: Hw2Lang): string | undefined {
  if (key === undefined) return undefined
  if (!key.startsWith('.')) return key
  const hit = lang.get(key.slice(1).split('?')[0])
  return hit === undefined ? undefined : plainText(hit)
}

/**
 * A skill or talent dict's shown text made literal (a description in AE's
 * terms from text.ts `HW2_AE_DESCS`, else HW2's, else one HW2's English file
 * lacks from `HW2_MISSING_DESCS`); the HW2-only text keys go.
 */
function textFor(dict: SvalNode, lang: Hw2Lang): string {
  const id = textOf(dict, 'id') ?? ''
  for (const key of ['name', 'description']) {
    const node = get(dict, key)
    if (node === undefined) continue
    const lit = key === 'description' ? (HW2_AE_DESCS[id] ?? literal(node.text.trim(), lang) ?? HW2_MISSING_DESCS[id]) : literal(node.text.trim(), lang)
    node.text = lit ?? node.text.trim()
  }
  remove(dict, 'type-name')
  remove(dict, 'description-params')
  return textOf(dict, 'name') ?? textOf(dict, 'id') ?? ''
}

/** A skill's or talent's description with its first level's numbers after it. */
function withLines(dict: SvalNode, lines: (level: SvalNode) => readonly string[] | undefined): void {
  const d = get(dict, 'description')
  if (d !== undefined) d.text = withNumbers(d.text, lines(dict))
}

// ---- the shop ------------------------------------------------------------

function tierOf(dict: SvalNode, fallback: number): number {
  const t = textOf(dict, 'tier')
  return t === undefined ? fallback : (TIER_LEVEL[t] ?? fallback)
}

/** A column level at AE's talent price for it (shop.ts `AE_TALENT_PRICES`). */
function aePrice(column: ShopColumn, level: number): Price {
  const l = Math.max(1, Math.min(level, COLUMN_TOP))
  return { category: `${column}${l}`, cost: AE_TALENT_PRICES[l - 1] }
}

const columnOf = (p: Price): ShopColumn => (p.category.startsWith('def') ? 'def' : 'off')

function shopKeys(dict: SvalNode, price: Price, lvl: number, after: string): void {
  put(dict, scalar('string', 'category', price.category), after)
  put(dict, scalar('int', 'cost', String(price.cost)), 'category')
  put(dict, scalar('int', 'lvl', String(lvl)), 'cost')
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
const roman = (n: number): string => ROMAN[n - 1] ?? String(n)

/** A level's shown numbers (numbers.ts), by its dict. */
type LevelLines = (level: SvalNode) => readonly string[] | undefined

/** A talent's later levels, each sold on its own: name, text with its numbers and AE's price a column level up. */
function priceUpgrades(upgrades: SvalNode | undefined, name: string, description: string, column: ShopColumn, tier: number, lines: LevelLines): void {
  if (upgrades === undefined) return
  upgrades.children.forEach((u, k) => {
    if (u.tag !== 'dict') return
    put(u, scalar('string', 'name', `${name} ${roman(k + 2)}`))
    put(u, scalar('string', 'description', withNumbers(description, lines(u))), 'name')
    shopKeys(u, aePrice(column, tier + k + 1), k + 2, 'description')
  })
}

/**
 * A skill's own ranks as one talent, `<id>_rank`, its levels the ranks: each at
 * the twin's price for it (shop.ts), else AE's talent price a column level up.
 */
function rankTalent(root: SvalNode, name: string, prices: readonly Price[], column: ShopColumn, tier: number, lines: LevelLines): SvalNode | null {
  const upgrades = get(root, 'upgrades')
  const ranks = (upgrades?.children ?? []).filter((u) => u.tag === 'dict')
  if (ranks.length === 0) return null
  const priceAt = (k: number): Price => prices[k] ?? aePrice(column, tier + k)
  const id = `${textOf(root, 'id')}_rank`
  const description = `Ranks ${name} up, as Hammerwatch 2's skill points did.`
  const shown = ranks.map((r) => withNumbers(description, lines(r)))
  const talent = container('dict', undefined, [
    scalar('string', 'name', `${name} ${roman(2)}`),
    scalar('string', 'description', shown[0])
  ])
  const icon = get(root, 'icon')
  if (icon !== undefined) talent.children.push(clone(icon))
  talent.children.push(scalar('string', 'id', id))
  shopKeys(talent, priceAt(0), 1, 'id')
  talent.children.push(container('dict', 'skill', ranks[0].children.map(clone)))
  const later = container('array', 'upgrades', ranks.slice(1).map(clone))
  later.children.forEach((u, k) => {
    put(u, scalar('string', 'name', `${name} ${roman(k + 3)}`))
    put(u, scalar('string', 'description', shown[k + 1]), 'name')
    shopKeys(u, priceAt(k + 1), k + 2, 'description')
  })
  talent.children.push(later)
  return talent
}

function stringList(node: SvalNode | undefined): string[] {
  return (node?.children ?? []).map((c) => c.text.trim()).filter((s) => s !== '')
}

// ---- the skill -----------------------------------------------------------

export interface SkillContext extends ConstantContext {
  lang: Hw2Lang
  /** the skill file's stem: its own constants are named by it (`wiz_arc_lightning#StatBasedDamage.amount`) */
  stem: string
  /** the class's weapon elements, the main hand in the build's element */
  elements: Elements
  /** the twin table's row for it in this build (table.ts skillBalance) */
  row?: SkillBalance
  /** owned from the start (the attack and Skill 1), else bought */
  owned: boolean
  /** the column it sells in when the shop row names none */
  column: ShopColumn
  /** its prices (shop.ts skillShop): the skill's, if bought, and its ranks' */
  shop?: { buy?: Price; levels: readonly Price[] }
  /** the hover line on the selection screen (text.ts), for one of the class's first six skills */
  blurb?: string
  /** talent ids the build leaves out */
  drop: ReadonlySet<string>
  /** weapon binds the units this skill fires deal their damage through (`translateUnit`), by hand */
  unitWeaponBinds: ReadonlyMap<string, Hand>
  /** modifiers the skill carries for the class besides its own: the starting weapons' (build.ts startingItemModifiers) */
  extraModifiers?: readonly SvalNode[]
  /** a change to this one skill (variants.ts HW2_SKILL_TWEAKS) */
  tweak?: Hw2SkillTweak
  /** the class's buffs file, which holds its poison buffs (poison.ts) */
  poisonFile: string
  /** binds the units this skill fires poison through (`translateUnit`) */
  unitPoisonBinds?: ReadonlySet<string>
}

/**
 * A skill's tweak: its cooldowns set, and a buff's stacks it no longer needs
 * (its stop condition on them, its conditions on them, the AddStacks that spend
 * them) gone.
 */
function applyTweak(root: SvalNode, tweak: Hw2SkillTweak): void {
  const names = (n: SvalNode): string[] => n.children.map((c) => c.text.trim())
  walk(root, (n) => {
    if (tweak.cooldown !== undefined) {
      for (const c of n.children) if (c.name === 'cooldown' && (c.tag === 'int' || c.tag === 'float')) c.text = String(tweak.cooldown)
    }
    const buff = tweak.freeOf
    if (buff === undefined) return
    n.children = n.children.filter((c) => {
      if (c.name === 'stop-conditional' && names(c).includes(buff)) return false
      if (classOf(c) === 'AddStacks' && textOf(c, 'buff') === buff && Number(textOf(c, 'stacks') ?? '0') < 0) return false
      return true
    })
    // a condition list: `buff stacks`, the buff, an operator, a number
    for (const c of n.children) {
      if (c.name !== 'conditional' || c.tag !== 'array') continue
      const kept: SvalNode[] = []
      for (let i = 0; i < c.children.length; i++) {
        if (c.children[i].text.trim() === 'buff stacks' && c.children[i + 1]?.text.trim() === buff) {
          i += 3
          continue
        }
        kept.push(c.children[i])
      }
      c.children = kept
    }
    n.children = n.children.filter((c) => !(c.name === 'conditional' && c.tag === 'array' && c.children.length === 0))
  })
}

/**
 * A cast blocks the player's other skills from its start, as AE's own do
 * (Meteor Strike `blocking 0 1000`, castpoint 100; Fire Nova `0 240`). HW2's
 * often start later (its Meteor `200 450`, castpoint 330). Before the block,
 * an attack still fires, and AE's `CancelOther` (PlayerTargetingHelper.as)
 * then stops the cast before it lands: the user's left click cancelled
 * Meteor, 2026-12-08. So the block starts at 0 and lasts at least to the
 * cast point.
 */
function blockFromCastStart(root: SvalNode): void {
  walk(root, (n) => {
    const block = n.children.find((c) => c.name === 'blocking' && c.tag === 'ivec2')
    if (block === undefined) return
    const [from, to] = block.text.trim().split(/\s+/).map(Number)
    if (!(from > 0)) return
    const castpoint = Number(textOf(n, 'castpoint') ?? '0')
    block.text = `0 ${Math.max(to, Number.isFinite(castpoint) ? castpoint : 0)}`
  })
}

/**
 * HW2's actor-tag conditions AE can't meet. `tag has X` reads the target
 * unit's own `tags` (AE's CondActorTags), and no AE monster carries `enemy`:
 * Slice and Dice's stacks and Soul Conduit's souls, gated on it, never came.
 * Their hits only reach enemies already, so the gate keeps only its "an actor"
 * half (`only-actors`). Coordinated Attack's ranks II and III read
 * `wolf_coordinated` as an actor tag where rank I reads it, rightly, as a buff
 * tag: they take rank I's form.
 */
export function fixActorTags(root: SvalNode): void {
  walk(root, (n) => {
    let gated = false
    for (const c of n.children) {
      if (c.name !== 'conditional' || c.tag !== 'array') continue
      const out: SvalNode[] = []
      for (let i = 0; i < c.children.length; i++) {
        const tags = c.children[i + 2]
        if (c.children[i].text.trim() === 'tag' && c.children[i + 1]?.text.trim() === 'has' && tags !== undefined) {
          const names = tags.children.map((t) => t.text.trim())
          if (names.length === 1 && names[0] === 'enemy') {
            gated = true
            i += 2
            continue
          }
          if (names.length === 1 && names[0] === 'wolf_coordinated') {
            const s = c.children[i].tag
            out.push(scalar(s, undefined, 'buff'), scalar(s, undefined, 'has tag'), scalar(s, undefined, 'wolf_coordinated'))
            i += 2
            continue
          }
        }
        out.push(c.children[i])
      }
      c.children = out
    }
    n.children = n.children.filter((c) => !(c.name === 'conditional' && c.tag === 'array' && c.children.length === 0))
    if (gated && classOf(n) === undefined) put(n, scalar('bool', 'only-actors', 'true'))
  })
}

export interface Translated {
  text: string
  notes: string[]
}

export interface TranslatedSkill extends Translated {
  /** the shop's number lines of the skill and each sold talent, by level (numbers.ts), by id */
  numbers: Map<string, ShownLine[][]>
  /** what it poisons with: the class's buffs file needs those buffs (poison.ts) */
  poisons: Poisons
}

/** A skill's or talent's levels: its own dict, then each upgrade. */
function levelsOf(entry: SvalNode): SvalNode[] {
  return [entry, ...(get(entry, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict')]
}

/**
 * What HW2 showed of each entry (the skill, each talent): its number lines and
 * its levels' numbers, by id, from the file as HW2 wrote it.
 */
function hw2Numbers(root: SvalNode, lang: Hw2Lang): Map<string, { lines: ReturnType<typeof paramLines>; levels: Array<Map<string, number>> }> {
  const out = new Map<string, { lines: ReturnType<typeof paramLines>; levels: Array<Map<string, number>> }>()
  for (const e of [root, ...(get(root, 'modifier-skills')?.children ?? []).filter((t) => t.tag === 'dict')]) {
    const id = textOf(e, 'id')
    if (id !== undefined) out.set(id, { lines: paramLines(e, lang), levels: cumulativeNumbers(levelsOf(e)) })
  }
  return out
}

/** Each translated level's shown lines, by its dict: HW2's lines in AE's numbers. */
function aeNumbers(root: SvalNode, hw2: ReturnType<typeof hw2Numbers>): Map<SvalNode, ShownLine[]> {
  const out = new Map<SvalNode, ShownLine[]>()
  for (const e of [root, ...(get(root, 'modifier-skills')?.children ?? []).filter((t) => t.tag === 'dict')]) {
    const id = textOf(e, 'id') ?? ''
    const was = hw2.get(id)
    if (was === undefined || was.lines.length === 0) continue
    const levels = levelsOf(e)
    const shown = numberLines(was.lines, was.levels, cumulativeNumbers(levels), HW2_TALENT_NUMBERS[id])
    levels.forEach((l, k) => out.set(l, shown[k]))
  }
  return out
}

/**
 * Drops every `modifiers` list a pass left empty (and empty inner lists).
 * AE's LoadIModifiers reads each level's first entry once any level (a talent)
 * has nested lists, so an empty one threw when the shop loaded the skill and
 * the player was never built: invisible, the shop freezing (2026-12-11, the
 * Poisoner; Haste's Storm build had one too).
 */
function pruneEmptyModifiers(node: SvalNode): void {
  for (const c of node.children) pruneEmptyModifiers(c)
  node.children = node.children.filter((c) => {
    if (c.tag !== 'array' || c.name !== 'modifiers') return true
    c.children = c.children.filter((k) => !(k.tag === 'array' && k.children.length === 0))
    return c.children.length > 0
  })
}

export function translateSkill(text: string, ctx: SkillContext): TranslatedSkill {
  const notes: string[] = []
  const root = parseSval(expandSvalMacros(text))
  if (root.tag !== 'dict') throw new Error('a skill file is one <dict>')
  const hw2Shown = hw2Numbers(parseSval(expandSvalMacros(text)), ctx.lang)

  if (ctx.tweak !== undefined) applyTweak(root, ctx.tweak)

  // what the class's starting weapons gave, carried by this skill
  if (ctx.extraModifiers !== undefined && ctx.extraModifiers.length > 0) {
    const skill = get(root, 'skill')
    if (skill !== undefined) {
      let mods = get(skill, 'modifiers')
      if (mods === undefined) skill.children.push((mods = container('array', 'modifiers', [])))
      let first = mods.children.find((c) => c.tag === 'array')
      if (first === undefined) mods.children.push((first = container('array', undefined, [])))
      first.children.push(...ctx.extraModifiers.map(clone))
    }
  }

  // stamina, attributes, elemental resistance and its penetration
  const dead = stripUnsupported(root)
  fixActorTags(root)
  blockFromCastStart(root)

  // AE's numbers (table.ts): its constants, then its binds over the skill's levels
  applyConstants(root, ctx.stem, ctx)
  const weaponBinds = new Map(ctx.unitWeaponBinds)
  toDamage(root, ctx.elements, weaponBinds)
  splitCustomStats(root, weaponBinds, ctx.elements)
  if (ctx.row !== undefined) applyRow(root, ctx.row, weaponBinds, ctx.elements)
  // HW2's poison as AE's poison buff, at the numbers just set (poison.ts)
  const poisons = poisonTree(root, ctx.poisonFile)
  poisonBinds(root, new Set([...poisons.binds, ...(ctx.unitPoisonBinds ?? [])]), ctx.poisonFile, poisons)
  const shown = aeNumbers(root, hw2Shown)
  const lines: LevelLines = (level) => shown.get(level)?.map((l) => l.text)
  // the levels left doing nothing in AE (they only raised an attribute or stamina) aren't sold
  const upgrades = get(root, 'upgrades')
  if (upgrades !== undefined) upgrades.children = upgrades.children.filter((u) => u.tag !== 'dict' || effective(u, dead))
  for (const t of get(root, 'modifier-skills')?.children ?? []) {
    const ups = get(t, 'upgrades')
    if (ups !== undefined) ups.children = ups.children.filter((u) => u.tag !== 'dict' || effective(u, dead))
  }

  // the skill
  const name = textFor(root, ctx.lang)
  withLines(root, lines)
  const tier = tierOf(root, 1)
  // a skill that does nothing in AE by itself (it only raised attributes, resistances or stamina)
  // isn't sold: it comes owned, so its talents are bought straight away
  const free = !ctx.owned && !effective(get(root, 'skill') ?? container('dict', 'skill', []), dead) && (upgrades?.children.length ?? 0) === 0
  if (free) notes.push('owned from the start: by itself it only raised attributes, resistances or stamina; its talents are for sale')
  const owned = ctx.owned || free
  // what the selection screen shows on hover (AE's PlayerClass.as)
  if (ctx.blurb !== undefined) {
    put(root, scalar('string', 'alt-name', name), 'name')
    put(root, scalar('string', 'alt-description', ctx.blurb), 'alt-name')
  }
  put(root, scalar('int', 'starting-level', owned ? '1' : '0'), 'id')
  const buy = ctx.shop?.buy ?? aePrice(ctx.column, tier)
  // its talents sell in the column it's bought in
  const column = ctx.shop?.buy === undefined ? ctx.column : columnOf(ctx.shop.buy)
  if (!owned) shopKeys(root, buy, 1, 'starting-level')
  // ranks the shop row doesn't price (a passive's, a buff's) start a column level above the skill
  const rankFrom = owned ? tier : Number(buy.category.slice(3)) + 1
  const rankLevels = (upgrades?.children ?? []).filter((u) => u.tag === 'dict')
  const rank = rankTalent(root, name, ctx.shop?.levels ?? [], column, rankFrom, lines)
  put(root, container('array', 'upgrades', []), 'skill')

  // its talents
  let talents = (get(root, 'modifier-skills')?.children ?? []).filter((t) => t.tag === 'dict')
  const dropped: string[] = []
  const kept = new Set<string>()
  talents = talents.filter((t) => {
    const id = textOf(t, 'id') ?? ''
    if (ctx.drop.has(id)) {
      dropped.push(id)
      return false
    }
    if (!effective(get(t, 'skill') ?? container('dict', 'skill', []), dead) && (get(t, 'upgrades')?.children.length ?? 0) === 0) {
      dropped.push(id)
      notes.push(`talent ${id} left out: it only raised attributes, resistances or stamina, which AE has no use for`)
      return false
    }
    const blocker = stringList(get(t, 'blocked-by-skills')).find((b) => kept.has(b))
    if (blocker !== undefined) {
      dropped.push(id)
      notes.push(`talent ${id} left out: it excludes ${blocker}, kept first`)
      return false
    }
    kept.add(id)
    return true
  })
  // a talent that needs a dropped one goes too
  for (let changed = true; changed; ) {
    changed = false
    talents = talents.filter((t) => {
      const needs = stringList(get(t, 'required-skills')).find((r) => dropped.includes(r))
      if (needs === undefined) return true
      dropped.push(textOf(t, 'id') ?? '')
      notes.push(`talent ${textOf(t, 'id')} left out: it needs ${needs}`)
      changed = true
      return false
    })
  }
  for (const t of talents) {
    remove(t, 'blocked-by-skills')
    const tName = textFor(t, ctx.lang)
    const tDesc = textOf(t, 'description') ?? ''
    withLines(t, lines)
    const tTier = tierOf(t, tier)
    put(t, scalar('int', 'starting-level', '0'), 'id')
    shopKeys(t, aePrice(column, tTier), 1, 'starting-level')
    priceUpgrades(get(t, 'upgrades'), tName, tDesc, column, tTier, lines)
  }
  put(root, container('array', 'modifier-skills', rank === null ? talents : [rank, ...talents]), 'upgrades')

  // what the shop shows: the skill's level, then its ranks', and each kept talent's levels
  const numbers = new Map<string, ShownLine[][]>()
  const sold = (levels: readonly SvalNode[]): ShownLine[][] => levels.map((l) => shown.get(l) ?? [])
  numbers.set(textOf(root, 'id') ?? '', sold([root, ...rankLevels]))
  for (const t of talents) numbers.set(textOf(t, 'id') ?? '', sold(levelsOf(t)))

  pruneEmptyModifiers(root)
  return { text: writeSvalNode(root), notes, numbers, poisons }
}

// ---- units ---------------------------------------------------------------

/** A flat `<dict>` (no dict inside) naming a script class. */
function flatDicts(cls: string): RegExp {
  const inner = '(?:(?!<\\/?dict\\b)[\\s\\S])*?'
  return new RegExp(`<dict>(${inner}<string name="class">${cls.replace(/:/g, '\\:')}<\\/string>${inner})<\\/dict>`, 'g')
}

const SCENES = ['physical', 'fire', 'ice', 'lightning', 'poison', 'pure']

export interface UnitContext extends ConstantContext {
  /** the class's weapon elements, the main hand in the build's element */
  elements: Elements
  /** the class's buffs file, which holds its poison buffs (poison.ts) */
  poisonFile: string
}

export interface TranslatedUnit extends Translated {
  /** weapon binds the unit's damage reads, by hand: the skill splits their values by element */
  weaponBinds: Map<string, Hand>
  /** what it poisons with (poison.ts) */
  poisons: Poisons
  changed: boolean
}

const REPLACE = /^(%replace\s+(\w+)\s+)(\S+)/gm

/**
 * HW2's projectile parts AE has no class for: a hit's extra lifetime
 * (`TimeToLive`), finding a new target after a hit (`Retargeter`), a weaving
 * path (`DirectionSteering`), a sound that flies along
 * (`AttachedLoopingSound`). Spectral wolves, the demon's tail, soul daggers,
 * the wind weaver, the hammer and the soul vortex.
 */
export const HW2_ONLY_PROJECTILE_PARTS = ['Projectile::TimeToLive', 'Projectile::Retargeter', 'Projectile::DirectionSteering', 'Projectile::AttachedLoopingSound']

/**
 * A unit (or `.inc`) at HW2 path `path`: the table's constants written in
 * (its script dicts' numbers, and the `%replace` values it sets an include's
 * macros with), its `PlayerDamage` and `StatBasedDamage` as AE's `Damage`, and
 * the wizard's element visual fixed to the main hand's first element.
 * Textual: units mix XML attributes with SVAL, which the tree reader doesn't
 * keep. An empty path writes no constants (a summon's copy, already done).
 */
export function translateUnit(path: string, text: string, ctx: UnitContext): TranslatedUnit {
  const notes: string[] = []
  const weaponBinds = new Map<string, Hand>()
  let changed = false
  const seen = new Map<string, number>()
  let out = editUnitDicts(text, (dict) => {
    const before = writeSvalNode(dict)
    if (path !== '') applyConstants(dict, path, ctx, seen)
    toDamage(dict, ctx.elements, weaponBinds)
    if (writeSvalNode(dict) === before) return null
    changed = true
    return dict
  })
  // HW2's poison as AE's poison buff (poison.ts)
  const poisoned = poisonUnit(out, ctx.poisonFile)
  if (poisoned.text !== out) changed = true
  out = poisoned.text
  if (path !== '') {
    out = out.replace(REPLACE, (all, head: string, name: string, value: string) => {
      const id = `${path}#${name}`
      const v = ctx.constants[id]
      if (v === undefined) return all
      ctx.applied.add(id)
      if (isKeep(v) || String(v) === value) return all
      changed = true
      return `${head}${v}`
    })
  }
  // projectile parts AE has no class for: the log said so and the projectile went
  // on without them (2026-12-10), so they go
  for (const cls of HW2_ONLY_PROJECTILE_PARTS) {
    out = out.replace(flatDicts(cls), () => {
      changed = true
      return ''
    })
  }
  const element = ctx.elements.main[0]?.element
  // the visual picked the scene and hit effect from the weapon; the Explode
  // effects play the element's hit effect instead
  const fx: string[] = []
  out = out.replace(flatDicts('Projectile::PlayerWizardVisual'), (_all, inner: string) => {
    changed = true
    const dict = parseSval(`<dict>${inner}</dict>`)
    const bind = element === undefined ? undefined : textOf(dict, `${element}-hit-bind`)
    if (bind !== undefined) fx.push(bind)
    return ''
  })
  if (fx.length > 0) out = out.replace(/(<string name="class">Explode<\/string>)/g, `$1\n<string name="fx-bind">${fx[0]}</string>`)
  if (changed && element !== undefined && SCENES.includes(element)) {
    out = out.replace(/<scenes default="(\w+)">/, (all, current: string) =>
      current !== element && new RegExp(`<scene name="${element}"`).test(out) ? `<scenes default="${element}">` : all
    )
  }
  return { text: out, notes, weaponBinds, poisons: poisoned.found, changed }
}

// ---- shared files --------------------------------------------------------

/**
 * A class's shared file at HW2 path `file`, its buffs
 * (`tweak/buffs/buffs_paladin.sval`) or floating actions
 * (`players/ranger/skills/actions.sval`): without what AE doesn't support
 * (`stripUnsupported`: Inner Flame's fire resistance), its `StatBasedDamage`
 * as AE's `Damage`, and the table's constants written into each entry (Battle
 * Banner's +25/35/50%). Null when nothing in it changes.
 */
export function translateShared(file: string, text: string, ctx: UnitContext): string | null {
  const { tree, write } = sharedFile(text)
  const before = writeSvalNode(tree)
  stripUnsupported(tree)
  fixActorTags(tree)
  for (const entry of entryList(tree).children) {
    const name = entryName(entry)
    if (name !== undefined) applyConstants(entry, `${file}:${name}`, ctx)
  }
  toDamage(tree, ctx.elements, new Map())
  return writeSvalNode(tree) === before ? null : write(tree)
}
