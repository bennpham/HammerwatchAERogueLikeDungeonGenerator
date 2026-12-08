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
import { fmtNum, parseSval, writeSvalNode } from '../../../ae/sval'
import type { SvalNode } from '../../../ae/sval'
import { expandSvalMacros } from './macros'
import type { Hw2SkillTweak, WeaponDamage } from './variants'

export type Hand = 'main' | 'off'

/** How a damage bind's value turns flat: by the weapon in a hand, or times a stat. */
export type BindScale = Hand | { stat: string; times: number; /** false for a regen, which keeps its decimals */ whole?: boolean }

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
function flatDamage(dict: SvalNode, weapons: Readonly<Record<Hand, WeaponDamage>>, binds: Map<string, BindScale>, notes: string[]): void {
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

/**
 * HW2's `StatBasedDamage` (an amount per point of the player's strength,
 * dexterity, intelligence or level) as AE `Damage`, flat at the build's HW2
 * level-1 stats: AE classes have no attributes, and AE's own StatBasedDamage
 * reads `str`/`dex`/`int` amounts, not HW2's `stat` and `amount`. So HW2's
 * spectral wolves dealt nothing (2026-11-30). Stats the build has no number
 * for (armor, current mana) stay as they are. Records the bind and its stat.
 */
function flatStatDamage(dict: SvalNode, stats: Readonly<Record<string, number>>, binds: Map<string, BindScale>): void {
  const stat = textOf(dict, 'stat')
  const times = stat === undefined ? undefined : stats[stat]
  if (stat === undefined || times === undefined) return
  const type = textOf(dict, 'type') ?? 'physical'
  const bind = textOf(dict, 'amount-bind')
  const amount = Number(textOf(dict, 'amount') ?? '0')
  const kept = dict.children.filter((c) => !['class', 'type', 'stat', 'amount', 'amount-bind'].includes(c.name ?? ''))
  const out: SvalNode[] = [scalar('string', 'class', 'Damage')]
  if (bind !== undefined) {
    out.push(scalar('string', `${type}-bind`, bind))
    binds.set(bind, { stat, times })
  } else out.push(scalar('int', type, String(Math.round(amount * times))))
  dict.children = [...out, ...kept]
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

/** Post-order: children first, so a wrapper sees its list as it ends up. */
function strip(node: SvalNode, dropped: Set<string>): void {
  // before its own stamina keys go, which tell it apart
  node.children = node.children.filter((c) => !staminaTrade(c))
  for (const c of node.children) strip(c, dropped)
  node.children = node.children.filter((c) => {
    if (c.name !== undefined && STAMINA_KEY.test(c.name)) return false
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
      if (c.children.some((b) => b.name === undefined || !dead.has(b.name))) return true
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

/** Every `binds` value a damage bind names, made flat: times the weapon's damage (per element), or times the stat. */
function scaleBinds(root: SvalNode, binds: ReadonlyMap<string, BindScale>, weapons: Readonly<Record<Hand, WeaponDamage>>): void {
  if (binds.size === 0) return
  walk(root, (n) => {
    if (n.tag !== 'dict' || n.name !== 'binds') return
    const out: SvalNode[] = []
    for (const c of n.children) {
      const scale = c.name === undefined ? undefined : binds.get(c.name)
      if (scale === undefined || (c.tag !== 'int' && c.tag !== 'float')) {
        out.push(c)
        continue
      }
      const v = Number(c.text.trim())
      if (typeof scale !== 'string') {
        if (scale.whole === false) out.push(scalar('float', c.name!, fmtNum(Math.round(v * scale.times * 100) / 100)))
        else out.push(scalar('int', c.name!, String(v > 0 ? Math.max(1, Math.round(v * scale.times)) : 0)))
        continue
      }
      weapons[scale].forEach((w, i) => {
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
  /** the build's HW2 level-1 stats (`str`, `dex`, `int`, `lvl`), for stat-based damage */
  stats: Readonly<Record<string, number>>
  /** binds the translated units this skill fires deal weapon or stat damage through */
  unitBinds: ReadonlyMap<string, BindScale>
  /** modifiers the skill carries for the class besides its own: the starting weapons' (build.ts startingItemModifiers) */
  extraModifiers?: readonly SvalNode[]
  /** a change to this one skill (variants.ts HW2_SKILL_TWEAKS) */
  tweak?: Hw2SkillTweak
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

export interface Translated {
  text: string
  notes: string[]
}

export function translateSkill(text: string, ctx: SkillContext): Translated {
  const notes: string[] = []
  const root = parseSval(expandSvalMacros(text))
  if (root.tag !== 'dict') throw new Error('a skill file is one <dict>')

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

  // weapon damage → flat
  const binds = new Map(ctx.unitBinds)
  walk(root, (n) => {
    if (classOf(n) === 'PlayerDamage') flatDamage(n, ctx.weapons, binds, notes)
    if (classOf(n) === 'StatBasedDamage') flatStatDamage(n, ctx.stats, binds)
  })
  scaleBinds(root, binds, ctx.weapons)
  // the levels left doing nothing in AE (they only raised an attribute or stamina) aren't sold
  const upgrades = get(root, 'upgrades')
  if (upgrades !== undefined) upgrades.children = upgrades.children.filter((u) => u.tag !== 'dict' || effective(u, dead))
  for (const t of get(root, 'modifier-skills')?.children ?? []) {
    const ups = get(t, 'upgrades')
    if (ups !== undefined) ups.children = ups.children.filter((u) => u.tag !== 'dict' || effective(u, dead))
  }

  // the skill
  const name = textFor(root, ctx.lang)
  const tier = tierOf(root, 1)
  // a skill that does nothing in AE by itself (it only raised attributes, resistances or stamina)
  // isn't sold: it comes owned, so its talents are bought straight away
  const free = !ctx.owned && !effective(get(root, 'skill') ?? container('dict', 'skill', []), dead) && (upgrades?.children.length ?? 0) === 0
  if (free) notes.push('owned from the start: by itself it only raised attributes, resistances or stamina; its talents are for sale')
  const owned = ctx.owned || free
  put(root, scalar('int', 'starting-level', owned ? '1' : '0'), 'id')
  if (!owned) shopKeys(root, ctx.column, tier, costOf(get(root, 'skill')), 1, 'starting-level')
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
  stats: Readonly<Record<string, number>>
}

export interface TranslatedUnit extends Translated {
  /** binds the unit's damage reads, with how they turn flat */
  binds: Map<string, BindScale>
  changed: boolean
}

/**
 * A unit's (or `.inc`'s) `PlayerDamage` as flat damage, and the wizard's
 * element visual fixed to the main hand's first element. Textual: units mix
 * XML attributes with SVAL, which the tree reader doesn't keep.
 */
export function translateUnit(text: string, ctx: UnitContext): TranslatedUnit {
  const notes: string[] = []
  const binds = new Map<string, BindScale>()
  let changed = false
  let out = text.replace(flatDicts('PlayerDamage'), (_all, inner: string) => {
    changed = true
    const dict = parseSval(`<dict>${inner}</dict>`)
    flatDamage(dict, ctx.weapons, binds, notes)
    return writeSvalNode(dict).trimEnd()
  })
  out = out.replace(flatDicts('StatBasedDamage'), (all, inner: string) => {
    const dict = parseSval(`<dict>${inner}</dict>`)
    const before = writeSvalNode(dict)
    flatStatDamage(dict, ctx.stats, binds)
    const after = writeSvalNode(dict)
    if (after === before) return all
    changed = true
    return after.trimEnd()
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

// ---- buffs ---------------------------------------------------------------

/**
 * A class's buff file (`tweak/buffs/buffs_paladin.sval`) without what AE
 * doesn't support (`stripUnsupported`): Inner Flame's fire resistance. Null
 * when nothing in it changes.
 */
export function translateBuffs(text: string): string | null {
  const root = parseSval(expandSvalMacros(text))
  const before = writeSvalNode(root)
  stripUnsupported(root)
  const after = writeSvalNode(root)
  return after === before ? null : after
}
