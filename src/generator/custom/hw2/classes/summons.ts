/**
 * A player's summons with their numbers written in. HW2's summons read them
 * from the summoning skill's binds (the ranger's wolf: `hp-bind wolf-hp`,
 * `physical-bind wolf-dmg`). In AE those come back empty, so the wolf had 1
 * health and dealt nothing (2026-11-30), though AE's code for it reads like
 * HW2's. So each summon unit (and the includes under it) is copied once per
 * level of the skill (its base, each rank, each talent level that swaps the
 * summon), with every numeric bind the level knows written as the number, and
 * the skill's bind for that summon points at the level's copy.
 *
 * - A summon named literally by a `SpawnUnit` (`<string name="unit">`) is
 *   spawned through a bind of its own instead, so a rank can swap it.
 * - A `Modifiers::ModifySummons` naming a summon names every copy (one dict
 *   each): it counts the summons it allows by unit producer.
 * - Binds that aren't numbers (buffs) stay binds, as before.
 * - A talent that only changes such numbers (the wolf's bleed chance) doesn't
 *   reach the summon.
 * - A bind the skill doesn't set takes another skill's first-level number
 *   (`others`), else it stays a bind.
 * - With `areas`, a danger area the skill spawns is baked as a summon: the
 *   Smoke Screen's poison read `area-poison-dmg` and dealt 0 (2026-12-10).
 *   Only where the skill has no ranks: a talent that swaps an area the ranks
 *   set would take their numbers away (`lost`), and other skills' areas get
 *   their binds as AE spawns them.
 * - So is one of the class's stacks (`tweak/buffs/stacks_warlock.sval:
 *   shadow_tendrils_default`) that shoots or spawns the class's units: AE
 *   runs a stack's effects with no skill behind them, so the Shadow Tendrils
 *   it shot read `tendril-dmg` as nothing and dealt nothing (2026-12-10). Its
 *   copy is the stack alone, in a file of its own, naming the units' copies.
 * - **A talent that swaps or sets a summon the ranks also set** is a mutation,
 *   as the Serious Sam mod's rocket that a talent turns into a cannonball while
 *   the damage upgrades still count (the user, 2026-12-10). AE gives a bind one
 *   level's value, so the talent's numbers and the rank's can't meet in one
 *   bind. Instead each rank (the base too) also names, in `<bind>__<talent>_<k>`,
 *   a copy with its numbers and the talent's level k, and each talent level
 *   spawns through that bind: its own `actions`, the skill's with the bind
 *   renamed (a talent's actions win over the skill's in AE, as Ice Block's
 *   cast does), down to a copy of a unit on the way (the trap's throw). So
 *   owning rank r and talent level k spawns copy (r, k) (`mutated`). Only one
 *   talent's actions can win: so only a skill's one clashing talent mutates,
 *   and none beside a talent with actions of its own; otherwise its numbers
 *   are `lost`.
 *
 * Pure: text in, text out.
 */
import { escapeXml, parseSval, writeSvalNode } from '../../../ae/sval'
import type { SvalNode } from '../../../ae/sval'
import { stackEntries, stacksFile } from './redesign'

export interface SummonContext {
  /** the class folder (`ranger`): only its own units are summons */
  base: string
  /** names the copies (`beastmaster`) */
  variant: string
  /** a unit or include by HW2 path: the translated copy if there is one, else HW2's */
  read(path: string): string | null
  /**
   * The unit translation, run again over a copy once its binds are written in:
   * the fiend's StatBasedDamage names its stat through a bind (`stat-bind
   * dmg-stat`), so only then can it be made flat (it dealt nothing, 2026-12-01).
   */
  finish?: (text: string) => string
  /** danger areas are summons too (the Smoke Screen's cloud) */
  areas?: boolean
  /**
   * Numbers the build's other skills set at their first level, written in for
   * binds the summoning skill doesn't set: the wolf's pack-leader nova reads
   * Wolf Pack's `wolf-num`. Left a bind, AE read it as the wolf was built,
   * before it had an owner, and stopped on a null pointer (2026-12-10).
   */
  others?: ReadonlyMap<string, SvalNode>
}

export interface BakedSummons {
  text: string
  /** the summon copies, by HW2 path */
  files: Map<string, string>
  notes: string[]
  /**
   * Talent levels whose numbers can't reach a summon the ranks also set:
   * AE gives a bind one level's value, a talent's over a rank's, so a copy
   * either keeps the rank's numbers or the talent's (`<talent> <level>: <bind>`)
   */
  lost: string[]
  /** talents that mutate a summon the ranks set, by id: the binds they spawn through */
  mutated: Map<string, string[]>
}

/** The bind values written into a summon: numbers, and text (a buff's path, a unit's). */
const WRITTEN = new Set(['int', 'float', 'string', 'bool'])
/** Bounds the include walk under one summon; a summon has a handful. */
const MAX_CLOSURE = 40

function get(node: SvalNode, name: string): SvalNode | undefined {
  return node.children.find((c) => c.name === name)
}

function scalar(tag: string, name: string | undefined, text: string): SvalNode {
  const n: SvalNode = { tag, text, children: [] }
  if (name !== undefined) n.name = name
  return n
}

/** The binds dict of a level (a skill dict, or an upgrade), made when it has none. */
function bindsOf(level: SvalNode): SvalNode {
  let b = get(level, 'binds')
  if (b === undefined) {
    b = { tag: 'dict', name: 'binds', text: '', children: [] }
    level.children.push(b)
  }
  return b
}

function setBind(level: SvalNode, name: string, value: string): void {
  const b = bindsOf(level)
  const at = b.children.findIndex((c) => c.name === name)
  const node = scalar('string', name, value)
  if (at >= 0) b.children[at] = node
  else b.children.push(node)
}

/** A level's binds merged over `under`: name → its node (tag and text). */
function merged(under: ReadonlyMap<string, SvalNode>, level: SvalNode | undefined): Map<string, SvalNode> {
  const out = new Map(under)
  for (const c of (level === undefined ? undefined : get(level, 'binds'))?.children ?? []) if (c.name !== undefined) out.set(c.name, c)
  return out
}

function walk(node: SvalNode, visit: (n: SvalNode) => void): void {
  visit(node)
  for (const c of node.children) walk(c, visit)
}

/** The class's own unit and include paths a text names. */
function classRefs(text: string, base: string): string[] {
  const re = new RegExp(`players/${base}/[\\w/.-]+?\\.(?:unit|inc)\\b`, 'g')
  return [...new Set([...text.matchAll(re)].map((m) => m[0]))].sort()
}

/** `<string name="hp-bind">wolf-hp</string>`: the parameter and the bind it reads. */
const BIND_PARAM = /<string name="([\w-]+)-bind">([\w-]+)<\/string>/g

/** A stack of the class's: `tweak/buffs/stacks_warlock.sval:shadow_tendrils_default`. */
function stackRef(s: string, base: string): { file: string; id: string } | null {
  const m = new RegExp(`^(tweak/buffs/stacks_${base}\\.sval):([\\w-]+)$`).exec(s)
  return m === null ? null : { file: m[1], id: m[2] }
}

/** A summon, include or stack copy's name: `…__shadow_b.unit`, `…stacks_warlock__shadow_tendrils_default__shadow_b.sval:shadow_tendrils_default`. */
function copyName(p: string, base: string, suffix: string): string {
  const ref = stackRef(p, base)
  if (ref !== null) return `${ref.file.replace(/\.sval$/, `__${ref.id}__${suffix}.sval`)}:${ref.id}`
  return p.replace(/\.(unit|inc)$/, `__${suffix}.$1`)
}

export function bakeSummons(skillText: string, ctx: SummonContext): BakedSummons {
  const notes: string[] = []
  const files = new Map<string, string>()
  const root = parseSval(skillText)
  const skill = get(root, 'skill')
  const lost: string[] = []
  const mutated = new Map<string, string[]>()
  if (skill === undefined) return { text: skillText, files, notes, lost, mutated }

  /** A unit or include's text, or a stack's entry alone. */
  const readAny = (p: string): string | null => {
    const ref = stackRef(p, ctx.base)
    if (ref === null) return ctx.read(p)
    const file = ctx.read(ref.file)
    const entry = file === null ? undefined : stackEntries(file).find((d) => get(d, 'id')?.text.trim() === ref.id)
    return entry === undefined ? null : writeSvalNode(entry)
  }
  // a unit is a summon when something under it is a player-owned actor or a danger
  // area; a stack is one when the units under it read binds
  const closures = new Map<string, string[] | null>()
  const closureOf = (unit: string): string[] | null => {
    let c = closures.get(unit)
    if (c !== undefined) return c
    const seen: string[] = []
    const queue = [unit]
    let owned = false
    const isStack = stackRef(unit, ctx.base) !== null
    while (queue.length > 0 && seen.length <= MAX_CLOSURE) {
      const p = queue.shift()!
      if (seen.includes(p)) continue
      const t = readAny(p)
      if (t === null) continue
      seen.push(p)
      // a player's summon (PlayerOwnedActor…) or another unit owned by them (the rogue's
      // trap, OwnedTripMineP), or with `areas` a danger area: each takes its owner's
      // binds as it starts
      if (/<behavior class="(?:Player)?Owned\w*"/.test(t)) owned = true
      if (ctx.areas === true && /<behavior class="DangerArea\w*"/.test(t)) owned = true
      if (isStack && p !== unit && BIND_PARAM.test(t)) owned = true
      BIND_PARAM.lastIndex = 0
      queue.push(...classRefs(t, ctx.base))
    }
    c = owned ? seen : null
    closures.set(unit, c)
    return c
  }
  const isSummon = (path: string): boolean =>
    ((path.startsWith(`players/${ctx.base}/`) && path.endsWith('.unit')) || stackRef(path, ctx.base) !== null) && closureOf(path) !== null

  // A summon a SpawnUnit names literally. In the skill's own actions, which read the
  // skill's binds (the wolf's `unit-bind`), it's spawned through a bind of its own,
  // so a rank can swap it. Elsewhere (a talent's trigger effect, which may not read
  // them: Phase Shift's mirror images) the path itself becomes a copy, with the
  // numbers of the level it's written in.
  const base = bindsOf(skill)
  let literal = 0
  const elsewhere: Array<{ node: SvalNode; level: SvalNode }> = []
  const spawns = (n: SvalNode, chain: readonly SvalNode[]): void => {
    const cls = n.tag === 'dict' ? get(n, 'class')?.text.trim() : undefined
    if (cls !== undefined && cls !== 'Modifiers::ModifySummons') {
      // the unit it names: a SpawnUnit's, or what a projectile or effect leads to (the rogue's thrown trap)
      const unit = n.children.find((c) => c.tag === 'string' && c.name !== undefined && !c.name.endsWith('-bind') && c.name !== 'class' && isSummon(c.text.trim()))
      if (unit !== undefined) {
        const inActions = cls === 'SpawnUnit' && unit.name === 'unit' && chain[1] === skill && chain.some((c) => c.name === 'actions') && !chain.some((c) => c.name === 'modifiers')
        if (inActions) {
          const name = `summon-unit-${++literal}`
          base.children.push(scalar('string', name, unit.text.trim()))
          unit.name = 'unit-bind'
          unit.text = name
        } else {
          // the level is the nearest skill dict or upgrade above it
          const level = [...chain].reverse().find((c) => c === skill || c.name === 'skill' || (c.tag === 'dict' && chain[chain.indexOf(c) - 1]?.name === 'upgrades'))
          if (level !== undefined) elsewhere.push({ node: unit, level })
        }
      }
    }
    for (const c of n.children) spawns(c, [...chain, n])
  }
  spawns(root, [])

  // the summon binds, as the base knows them
  const summonBinds = (values: ReadonlyMap<string, SvalNode>): string[] =>
    [...values].filter(([, v]) => v.tag === 'string' && isSummon(v.text.trim())).map(([k]) => k)

  // a copy of a summon (and its includes) with the numbers a level knows
  const copies = new Map<string, string>()
  const allCopies = new Map<string, string[]>()
  const byNumbers = new Map<string, string>()
  const bake = (unit: string, own: ReadonlyMap<string, SvalNode>, tag: string): string => {
    const values = new Map([...(ctx.others ?? []), ...own])
    const closure = closureOf(unit)!
    const texts = new Map(closure.map((p) => [p, readAny(p)!]))
    // levels that give the summon the same numbers share one copy
    const numbers = closure
      .flatMap((p) => [...texts.get(p)!.matchAll(BIND_PARAM)].map((m) => m[2]))
      .filter((b) => WRITTEN.has(values.get(b)?.tag ?? ''))
      .sort()
      .map((b) => `${b}=${values.get(b)!.text.trim()}`)
    const key = `${unit}|${[...new Set(numbers)].join(',')}`
    const known = byNumbers.get(key)
    if (known !== undefined) return known
    const reads = (t: string): boolean => [...t.matchAll(BIND_PARAM)].some((m) => WRITTEN.has(values.get(m[2])?.tag ?? ''))
    const changed = new Set(closure.filter((p) => reads(texts.get(p)!)))
    for (let grew = true; grew; ) {
      grew = false
      for (const p of closure) {
        if (!changed.has(p) && classRefs(texts.get(p)!, ctx.base).some((r) => changed.has(r))) {
          changed.add(p)
          grew = true
        }
      }
    }
    if (!changed.has(unit)) return unit
    const named = new Map([...changed].map((p) => [p, copyName(p, ctx.base, `${ctx.variant}_${tag}`)]))
    for (const p of changed) {
      let t = texts.get(p)!.replace(BIND_PARAM, (all, param: string, bind: string) => {
        const v = values.get(bind)
        return v !== undefined && WRITTEN.has(v.tag) ? `<${v.tag} name="${param}">${escapeXml(v.text.trim())}</${v.tag}>` : all
      })
      t = t.replace(new RegExp(`players/${ctx.base}/[\\w/.-]+?\\.(?:unit|inc)\\b`, 'g'), (r) => named.get(r) ?? r)
      if (ctx.finish !== undefined) t = ctx.finish(t)
      const at = named.get(p)!
      const before = copies.get(at)
      if (before !== undefined && before !== t) throw new Error(`two different copies at ${at}`)
      copies.set(at, t)
    }
    const copy = named.get(unit)!
    allCopies.set(unit, [...new Set([...(allCopies.get(unit) ?? []), copy])])
    byNumbers.set(key, copy)
    return copy
  }

  /**
   * `node` with every read of a bind in `renames` renamed, and every class unit
   * it names that reads one (or names such a unit), not a summon, as a copy
   * that does the same (the trap's throw spawns `unit-bind trap-unit`).
   */
  const needsCopy = new Map<string, boolean>()
  const reads = (p: string, renames: ReadonlyMap<string, string>, depth: number): boolean => {
    const key = `${p}|${[...renames.keys()].join(',')}`
    const known = needsCopy.get(key)
    if (known !== undefined) return known
    if (depth > MAX_CLOSURE || isSummon(p)) return false
    const t = readAny(p)
    const out = t !== null && ([...t.matchAll(BIND_PARAM)].some((m) => renames.has(m[2])) || classRefs(t, ctx.base).some((q) => q !== p && reads(q, renames, depth + 1)))
    needsCopy.set(key, out)
    return out
  }
  const renameText = (t: string, renames: ReadonlyMap<string, string>, tag: string, depth: number): string =>
    t
      .replace(BIND_PARAM, (all, param: string, bind: string) => (renames.has(bind) ? `<string name="${param}-bind">${renames.get(bind)!}</string>` : all))
      .replace(new RegExp(`players/${ctx.base}/[\\w/.-]+?\\.(?:unit|inc)\\b`, 'g'), (p) => {
        if (depth > MAX_CLOSURE || !reads(p, renames, 0)) return p
        const at = copyName(p, ctx.base, `${ctx.variant}_${tag}`)
        if (!copies.has(at)) copies.set(at, renameText(readAny(p)!, renames, tag, depth + 1))
        return at
      })
  const throughUnits = (node: SvalNode, renames: ReadonlyMap<string, string>, tag: string): SvalNode => {
    const out = parseSval(renameText(writeSvalNode(node), renames, tag, 0))
    out.name = node.name
    return out
  }

  const v0 = merged(new Map(), skill)
  const baked = new Set<string>()
  /** Points a level's summon binds at the copies with the numbers it knows. */
  const point = (level: SvalNode, values: ReadonlyMap<string, SvalNode>, tag: string, only?: ReadonlySet<string>): void => {
    for (const name of summonBinds(values)) {
      if (only !== undefined && !only.has(name)) continue
      const unit = values.get(name)!.text.trim()
      const copy = bake(unit, values, tag)
      if (copy === unit) continue
      baked.add(unit)
      setBind(level, name, copy)
    }
  }
  // A talent's level k is the skill under the talent's first level and its level k
  // (PlayerBase.LoadSkills layers those, not the levels between: PlayerClass keeps
  // each level as written). Every level's binds are read before any is pointed at
  // a copy, so a level sees the summon, not the copy the level below now names.
  const levelsOf = (t: SvalNode): SvalNode[] =>
    [get(t, 'skill'), ...(get(t, 'upgrades')?.children ?? [])].filter((l): l is SvalNode => l !== undefined)
  const valuesAt = (levels: readonly SvalNode[], k: number): Map<string, SvalNode> =>
    k === 0 ? merged(v0, levels[0]) : merged(merged(v0, levels[0]), levels[k])
  const talents = get(root, 'modifier-skills')?.children ?? []
  const levelValues = new Map<SvalNode, Map<string, SvalNode>>([[skill, v0]])
  const ownBinds = new Map<SvalNode, Map<string, SvalNode>>()
  for (const t of talents) {
    const levels = levelsOf(t)
    levels.forEach((level, k) => {
      levelValues.set(level, valuesAt(levels, k))
      ownBinds.set(level, merged(new Map(), level))
    })
  }

  point(skill, v0, 'b')

  // the ranks
  const id = get(root, 'id')?.text.trim()
  const rank = talents.find((t) => get(t, 'id')?.text.trim() === `${id}_rank`)
  const byRank = new Set<string>()
  if (rank !== undefined) {
    levelsOf(rank).forEach((level, k) => {
      const values = levelValues.get(level)!
      for (const name of summonBinds(values)) byRank.add(name)
      point(level, values, `r${k + 1}`)
    })
  }
  // Another talent's level knows the skill and that talent. It gets copies of the
  // summons it swaps in, and of those whose numbers it sets (Phase Shift's mirror
  // images), except a summon the ranks already point: the talent's copy would
  // take the rank's numbers away while owned (the wolf's bleed chance).
  const readBy = (unit: string): Set<string> =>
    new Set((closureOf(unit) ?? []).flatMap((p) => [...(readAny(p) ?? '').matchAll(BIND_PARAM)].map((m) => m[2])))
  // a talent can mutate only when no talent of the skill has actions of its own (one talent's actions win)
  const actionsOwners = talents.filter((t) => t !== rank && levelsOf(t).some((l) => get(l, 'actions') !== undefined))
  const skillActions = get(skill, 'actions')
  const rankLevels: Array<{ level: SvalNode; values: ReadonlyMap<string, SvalNode> }> = [
    { level: skill, values: v0 },
    ...(rank === undefined ? [] : levelsOf(rank).map((level) => ({ level, values: levelValues.get(level)! })))
  ]
  // the rank-set summons each talent level swaps or sets the numbers of
  const clashesOf = (t: SvalNode): string[][] =>
    levelsOf(t).map((level) => {
      const own = ownBinds.get(level)!
      const values = levelValues.get(level)!
      const swaps = new Set(summonBinds(own))
      return summonBinds(values).filter((name) => byRank.has(name) && (swaps.has(name) || [...own.keys()].some((b) => readBy(values.get(name)!.text.trim()).has(b))))
    })
  // and the one talent that mutates: two would each need their actions to win
  const clashing = talents.filter((t) => t !== rank && clashesOf(t).some((c) => c.length > 0))
  const mutator = clashing.length === 1 && actionsOwners.length === 0 && skillActions !== undefined ? clashing[0] : undefined
  for (const t of talents) {
    if (t === rank) continue
    const tid = get(t, 'id')?.text.trim() ?? 't'
    const tLevels = levelsOf(t)
    const clashes = clashesOf(t)
    const mutates = t === mutator
    tLevels.forEach((level, k) => {
      const own = ownBinds.get(level)!
      const values = levelValues.get(level)!
      const swaps = new Set(summonBinds(own))
      for (const name of summonBinds(values)) {
        const reads = readBy(values.get(name)!.text.trim())
        const sets = [...own.keys()].some((b) => reads.has(b))
        // the ranks set this summon's numbers: a swap takes them away, and numbers alone don't reach it
        if (byRank.has(name) && (swaps.has(name) || sets) && !mutates) lost.push(`${tid} ${k + 1}: ${name}`)
        // a mutation spawns it through binds of its own (below)
        if (byRank.has(name) && mutates) swaps.delete(name)
        if (swaps.has(name) || byRank.has(name)) continue
        if (sets) swaps.add(name)
      }
      if (swaps.size > 0) point(level, values, `${tid}_${k + 1}`, swaps)
      if (!mutates || clashes[k].length === 0) return
      // each rank names its copy with this level's numbers; the level spawns through that bind
      const renames = new Map<string, string>()
      for (const name of clashes[k]) {
        const via = `${name}__${tid}_${k + 1}`
        renames.set(name, via)
        rankLevels.forEach(({ level: r, values: rv }, ri) => {
          // the talent's binds as written: a level below may have lost its swap already
          const both = new Map([...rv, ...ownBinds.get(tLevels[0])!, ...(k === 0 ? [] : ownBinds.get(level)!)])
          const unit = both.get(name)!.text.trim()
          const copy = bake(unit, both, `r${ri}_${tid}_${k + 1}`)
          if (copy !== unit) baked.add(unit)
          setBind(r, via, copy)
        })
        const b = get(level, 'binds')
        if (b !== undefined) b.children = b.children.filter((c) => c.name !== name)
        mutated.set(tid, [...new Set([...(mutated.get(tid) ?? []), via])])
      }
      const actions = parseSval(writeSvalNode(skillActions!))
      actions.name = 'actions'
      level.children.push(throughUnits(actions, renames, `${tid}_${k + 1}`))
    })
  }

  // the literal summons outside the skill's actions, with their level's numbers
  elsewhere.forEach(({ node, level }, i) => {
    const unit = node.text.trim()
    const copy = bake(unit, levelValues.get(level) ?? v0, `l${i + 1}`)
    if (copy === unit) return
    node.text = copy
    baked.add(unit)
  })

  // ModifySummons counts by producer: each one naming a summon names every copy
  walk(root, (n) => {
    n.children = n.children.flatMap((c) => {
      if (c.tag !== 'dict' || get(c, 'class')?.text.trim() !== 'Modifiers::ModifySummons') return [c]
      const unit = get(c, 'unit')?.text.trim()
      const all = unit === undefined ? undefined : allCopies.get(unit)
      if (all === undefined) return [c]
      return all.map((copy) => ({ ...c, children: c.children.map((k) => (k.name === 'unit' ? { ...k, text: copy } : k)) }))
    })
  })

  for (const [p, t] of copies) {
    // a stack's copy is a stacks file of its own
    const at = p.indexOf('.sval:')
    if (at < 0) files.set(p, t)
    else files.set(p.slice(0, at + '.sval'.length), stacksFile([parseSval(t)]))
  }
  if (baked.size > 0) notes.push(`summons with their numbers written in: ${[...baked].sort().join(', ')} (${copies.size} copies)`)
  for (const [tid, binds] of mutated) notes.push(`talent ${tid} mutates the summon under every rank: ${binds.join(', ')}`)
  return { text: baked.size > 0 || literal > 0 || mutated.size > 0 ? writeSvalNode(root) : skillText, files, notes, lost, mutated }
}
