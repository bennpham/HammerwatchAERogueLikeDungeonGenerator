/**
 * One Hammerwatch 2 skill file (or a unit it fires) rewritten for AE. Pure:
 * text in, text out. What changes, and why:
 *
 * - **Weapon damage → flat.** HW2 deals `PlayerDamage`, a multiple of the
 *   weapon in hand; AE classes hold none, so it would deal nothing. Each becomes
 *   AE's `Damage` per element of the class's HW2 starting weapon, and the bind it
 *   read is scaled by that weapon's damage (`proj-damage` 1.2 × 14 → 17).
 * - **Stamina** is gone from AE (`PointCost` is health and mana): every
 *   `stamina-*` key and `GivePercentageStamina` effect is dropped, so a dash
 *   is held back by its cooldown alone.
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
 *   tables, mostly in a form AE doesn't read, go.
 * - **The wizard's element** follows the weapon in HW2
 *   (`Projectile::PlayerWizardVisual`); here the build fixes it: the unit's
 *   default scene is that element's, and its hit effect plays from that
 *   element's bind.
 */
import { parseSval, writeSvalNode } from '../../../ae/sval'
import type { SvalNode } from '../../../ae/sval'
import { expandSvalMacros } from './macros'
import type { WeaponDamage } from './variants'

export type Hand = 'main' | 'off'

/** HW2's English text by key (no leading dot). */
export type Hw2Lang = ReadonlyMap<string, string>

/** Gold per HW2 skill point. AE's stock talents cost 400–6000 a level; HW2's cost 1–6 points. */
export const GOLD_PER_SKILL_POINT = 600

const TIER_LEVEL: Readonly<Record<string, number>> = { apprentice: 1, adept: 2, expert: 3, master: 4 }

export type ShopColumn = 'off' | 'def'
/** The highest level of each shop column AE sells. */
const COLUMN_TOP: Readonly<Record<ShopColumn, number>> = { off: 5, def: 4 }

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

/**
 * A `PlayerDamage` dict's children as AE `Damage`'s: one `<element>-bind` (or a
 * constant `<element>`) per element of the weapon. Records the bind and hand.
 */
function flatDamage(dict: SvalNode, weapons: Readonly<Record<Hand, WeaponDamage>>, binds: Map<string, Hand>, notes: string[]): void {
  const hand: Hand = textOf(dict, 'off-hand') === 'true' || textOf(dict, 'off-hand') === 't' ? 'off' : 'main'
  const weapon = weapons[hand]
  const bind = textOf(dict, 'mul-bind')
  const mulText = textOf(dict, 'mul')
  const kept = dict.children.filter((c) => !['class', 'off-hand', 'mul-bind', 'mul'].includes(c.name ?? ''))
  const out: SvalNode[] = [scalar('string', 'class', 'Damage')]
  if (weapon.length === 0) notes.push(`a ${hand}-hand PlayerDamage, but HW2's starting ${hand}-hand deals nothing: it deals nothing here too`)
  weapon.forEach((w, i) => {
    if (bind !== undefined) out.push(scalar('string', `${w.element}-bind`, elementBind(bind, i, w.element)))
    else out.push(scalar('int', w.element, String(Math.round(Number(mulText ?? '1') * w.damage))))
  })
  if (bind !== undefined) binds.set(bind, hand)
  dict.children = [...out, ...kept]
}

/** Every `binds` value a weapon-damage bind names, times the weapon's damage (per element). */
function scaleBinds(root: SvalNode, binds: ReadonlyMap<string, Hand>, weapons: Readonly<Record<Hand, WeaponDamage>>): void {
  if (binds.size === 0) return
  walk(root, (n) => {
    if (n.tag !== 'dict' || n.name !== 'binds') return
    const out: SvalNode[] = []
    for (const c of n.children) {
      const hand = c.name === undefined ? undefined : binds.get(c.name)
      if (hand === undefined || (c.tag !== 'int' && c.tag !== 'float')) {
        out.push(c)
        continue
      }
      const v = Number(c.text.trim())
      weapons[hand].forEach((w, i) => {
        const dmg = v > 0 ? Math.max(1, Math.round(v * w.damage)) : 0
        out.push(scalar('int', elementBind(c.name!, i, w.element), String(dmg)))
      })
    }
    n.children = out
  })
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

/** A skill or talent dict's shown text made literal; the HW2-only text keys go. */
function textFor(dict: SvalNode, lang: Hw2Lang): string {
  for (const key of ['name', 'description']) {
    const node = get(dict, key)
    if (node === undefined) continue
    const lit = literal(node.text.trim(), lang)
    node.text = lit ?? node.text.trim()
  }
  remove(dict, 'type-name')
  remove(dict, 'description-params')
  return textOf(dict, 'name') ?? textOf(dict, 'id') ?? ''
}

// ---- the shop ------------------------------------------------------------

function tierOf(dict: SvalNode, fallback: number): number {
  const t = textOf(dict, 'tier')
  return t === undefined ? fallback : (TIER_LEVEL[t] ?? fallback)
}

function costOf(level: SvalNode | undefined): number {
  const pts = level === undefined ? undefined : Number(textOf(level, 'skill-cost'))
  return GOLD_PER_SKILL_POINT * (pts !== undefined && Number.isFinite(pts) && pts > 0 ? pts : 1)
}

function shopKeys(dict: SvalNode, column: ShopColumn, level: number, cost: number, lvl: number, after: string): void {
  put(dict, scalar('string', 'category', `${column}${Math.min(level, COLUMN_TOP[column])}`), after)
  put(dict, scalar('int', 'cost', String(cost)), 'category')
  put(dict, scalar('int', 'lvl', String(lvl)), 'cost')
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
const roman = (n: number): string => ROMAN[n - 1] ?? String(n)

/** A talent's later levels, each sold on its own: name, text and price. */
function priceUpgrades(upgrades: SvalNode | undefined, name: string, description: string, column: ShopColumn, tier: number): void {
  if (upgrades === undefined) return
  upgrades.children.forEach((u, k) => {
    if (u.tag !== 'dict') return
    put(u, scalar('string', 'name', `${name} ${roman(k + 2)}`))
    put(u, scalar('string', 'description', description), 'name')
    shopKeys(u, column, tier + k + 1, costOf(u), k + 2, 'description')
  })
}

/** A skill's own ranks as one talent, `<id>_rank`, its levels the ranks. */
function rankTalent(root: SvalNode, name: string, column: ShopColumn, tier: number): SvalNode | null {
  const upgrades = get(root, 'upgrades')
  const ranks = (upgrades?.children ?? []).filter((u) => u.tag === 'dict')
  if (ranks.length === 0) return null
  const id = `${textOf(root, 'id')}_rank`
  const description = `Ranks ${name} up, as Hammerwatch 2's skill points did.`
  const talent = container('dict', undefined, [
    scalar('string', 'name', `${name} ${roman(2)}`),
    scalar('string', 'description', description)
  ])
  const icon = get(root, 'icon')
  if (icon !== undefined) talent.children.push(clone(icon))
  talent.children.push(scalar('string', 'id', id))
  shopKeys(talent, column, tier, costOf(ranks[0]), 1, 'id')
  talent.children.push(container('dict', 'skill', ranks[0].children.map(clone)))
  const later = container('array', 'upgrades', ranks.slice(1).map(clone))
  later.children.forEach((u, k) => {
    put(u, scalar('string', 'name', `${name} ${roman(k + 3)}`))
    put(u, scalar('string', 'description', description), 'name')
    shopKeys(u, column, tier + k + 1, costOf(u), k + 2, 'description')
  })
  talent.children.push(later)
  return talent
}

function stringList(node: SvalNode | undefined): string[] {
  return (node?.children ?? []).map((c) => c.text.trim()).filter((s) => s !== '')
}

// ---- the skill -----------------------------------------------------------

export interface SkillContext {
  lang: Hw2Lang
  /** the class's starting weapons, the main hand in the build's element */
  weapons: Readonly<Record<Hand, WeaponDamage>>
  /** owned from the start (the attack and Skill 1), else bought */
  owned: boolean
  column: ShopColumn
  /** talent ids the build leaves out */
  drop: ReadonlySet<string>
  /** binds the translated units this skill fires deal weapon damage through */
  unitBinds: ReadonlyMap<string, Hand>
}

export interface Translated {
  text: string
  notes: string[]
}

const STAMINA_KEY = /^(?:charge-)?stamina-/
/** Effects that do nothing in AE: stamina, and HW2's debug logging. */
const DROPPED_EFFECTS = new Set(['GivePercentageStamina', 'DebugLog'])

export function translateSkill(text: string, ctx: SkillContext): Translated {
  const notes: string[] = []
  const root = parseSval(expandSvalMacros(text))
  if (root.tag !== 'dict') throw new Error('a skill file is one <dict>')

  // stamina and no-op effects
  walk(root, (n) => {
    n.children = n.children.filter((c) => !(c.name !== undefined && STAMINA_KEY.test(c.name)) && !DROPPED_EFFECTS.has(classOf(c) ?? ''))
  })

  // weapon damage → flat
  const binds = new Map(ctx.unitBinds)
  walk(root, (n) => {
    if (classOf(n) === 'PlayerDamage') flatDamage(n, ctx.weapons, binds, notes)
  })
  scaleBinds(root, binds, ctx.weapons)

  // the skill
  const name = textFor(root, ctx.lang)
  const tier = tierOf(root, 1)
  put(root, scalar('int', 'starting-level', ctx.owned ? '1' : '0'), 'id')
  if (!ctx.owned) shopKeys(root, ctx.column, tier, costOf(get(root, 'skill')), 1, 'starting-level')
  const rank = rankTalent(root, name, ctx.column, tier)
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
    const tTier = tierOf(t, tier)
    put(t, scalar('int', 'starting-level', '0'), 'id')
    shopKeys(t, ctx.column, tTier, costOf(get(t, 'skill')), 1, 'starting-level')
    priceUpgrades(get(t, 'upgrades'), tName, textOf(t, 'description') ?? '', ctx.column, tTier)
  }
  put(root, container('array', 'modifier-skills', rank === null ? talents : [rank, ...talents]), 'upgrades')

  return { text: writeSvalNode(root), notes }
}

// ---- units ---------------------------------------------------------------

/** A flat `<dict>` (no dict inside) naming a script class. */
function flatDicts(cls: string): RegExp {
  const inner = '(?:(?!<\\/?dict\\b)[\\s\\S])*?'
  return new RegExp(`<dict>(${inner}<string name="class">${cls.replace(/:/g, '\\:')}<\\/string>${inner})<\\/dict>`, 'g')
}

const SCENES = ['physical', 'fire', 'ice', 'lightning', 'poison', 'pure']

export interface UnitContext {
  weapons: Readonly<Record<Hand, WeaponDamage>>
}

export interface TranslatedUnit extends Translated {
  /** binds the unit's damage reads, with the hand they scale by */
  binds: Map<string, Hand>
  changed: boolean
}

/**
 * A unit's (or `.inc`'s) `PlayerDamage` as flat damage, and the wizard's
 * element visual fixed to the main hand's first element. Textual: units mix
 * XML attributes with SVAL, which the tree reader doesn't keep.
 */
export function translateUnit(text: string, ctx: UnitContext): TranslatedUnit {
  const notes: string[] = []
  const binds = new Map<string, Hand>()
  let changed = false
  let out = text.replace(flatDicts('PlayerDamage'), (_all, inner: string) => {
    changed = true
    const dict = parseSval(`<dict>${inner}</dict>`)
    flatDamage(dict, ctx.weapons, binds, notes)
    return writeSvalNode(dict).trimEnd()
  })
  const element = ctx.weapons.main[0]?.element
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
  return { text: out, notes, binds, changed }
}
