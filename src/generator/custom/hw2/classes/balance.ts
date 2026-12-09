/**
 * The twin table's reading: AE's numbers for every Hammerwatch 2 skill in the
 * 20 builds (`table.ts`, from docs/plans/hw2-classes-balance.md, approved by
 * the user 2026-12-08). `sites.ts` lists the numbers; a test fails on one the
 * table doesn't name.
 *
 * Pure.
 */
import { parseSval, writeSvalNode } from '../../../ae/sval'
import type { SvalNode } from '../../../ae/sval'
import { expandSvalMacros } from './macros'
import { entryOf, numberSites, replacesOf, sharedFile, unitTree } from './sites'
import type { NumberSite, SiteSource } from './sites'
import { HW2_BALANCE } from './table'
import type { ClassBalance, SkillBalance } from './table'
import { stripUnsupported } from './translate'
import type { Hw2ClassId } from './variants'

/** HW2's `players/<class>/…` unit and include paths a text names. */
export function classUnitRefs(text: string, base: string): string[] {
  const re = new RegExp(`players/${base}/[\\w/.-]+?\\.(?:unit|inc)\\b`, 'g')
  return [...new Set([...text.matchAll(re)].map((m) => m[0]))].sort()
}

/**
 * The entries of shared files a text names: buffs
 * (`tweak/buffs/buffs_ranger.sval:wolf_pack`) and the class's floating actions
 * (`players/ranger/skills/actions.sval:sprout_1`).
 */
export function entryRefs(text: string, base: string): Array<{ file: string; name: string }> {
  const re = new RegExp(`(tweak/buffs/[\\w/]+\\.sval|players/${base}/skills/actions\\.sval):(\\w+)`, 'g')
  const seen = new Set<string>()
  const out: Array<{ file: string; name: string }> = []
  for (const m of text.matchAll(re)) {
    if (seen.has(m[0])) continue
    seen.add(m[0])
    out.push({ file: m[1], name: m[2] })
  }
  return out
}

/** Bounds the walk under one skill; a skill fires a handful of units and buffs. */
const MAX_REFS = 200

export interface Hw2SkillSite extends NumberSite {
  /** where the table sets it (`skill`, a talent id, `constants`), or undefined */
  covered?: string
}

function cloneTree(n: SvalNode): SvalNode {
  return { ...n, children: n.children.map(cloneTree) }
}

/**
 * What a HW2 skill fires, as `numberSites` reads it: its units (and the units
 * they name), and the buff and action entries any of them name.
 */
export function skillSources(base: Hw2ClassId, text: string, read: (path: string) => string | null): SiteSource[] {
  const out: SiteSource[] = []
  const seen = new Set<string>()
  const files = new Map<string, SvalNode | null>()
  const texts = [text]
  const bound = (): void => {
    if (seen.size > MAX_REFS) throw new Error(`more than ${MAX_REFS} units and buffs under one skill`)
  }
  for (let i = 0; i < texts.length; i++) {
    for (const p of classUnitRefs(texts[i], base)) {
      if (seen.has(p)) continue
      seen.add(p)
      bound()
      const t = read(p)
      if (t === null) continue
      out.push({ file: p, tree: unitTree(t), replaces: replacesOf(t) })
      texts.push(t)
    }
    for (const ref of entryRefs(texts[i], base)) {
      const key = `${ref.file}:${ref.name}`
      if (seen.has(key)) continue
      seen.add(key)
      bound()
      if (!files.has(ref.file)) {
        const t = read(ref.file)
        files.set(ref.file, t === null ? null : sharedFile(t).tree)
      }
      const file = files.get(ref.file)
      const entry = file === null || file === undefined ? undefined : entryOf(file, ref.name)
      if (entry === undefined) continue
      const tree = cloneTree(entry)
      stripUnsupported(tree)
      out.push({ file: key, tree })
      texts.push(writeSvalNode(entry))
    }
  }
  return out
}

/**
 * A HW2 skill's number sites, as the translator sees them (the unsupported
 * parts stripped), each marked with where the table covers it.
 */
export function hw2SkillSites(base: Hw2ClassId, stem: string, read: (path: string) => string | null): Hw2SkillSite[] {
  const text = read(`players/${base}/skills/${stem}.sval`)
  if (text === null) throw new Error(`Hammerwatch 2 has no ${base} skill ${stem}`)
  const root = parseSval(expandSvalMacros(text))
  stripUnsupported(root)
  const cls = HW2_BALANCE[base]
  return numberSites(stem, root, skillSources(base, text, read)).map((s) => {
    const covered = coverOf(s, cls.skills[stem], cls.constants)
    return covered === undefined ? s : { ...s, covered }
  })
}

/** Where the table sets a site: the skill's chain and its talents', or the class's constants. */
function coverOf(site: NumberSite, row: SkillBalance | undefined, constants: ClassBalance['constants']): string | undefined {
  if (site.id.includes('#')) return constants[site.id] === undefined ? undefined : 'constants'
  if (row === undefined) return undefined
  const chains = new Set(site.values.map((v) => (v.at === 'skill' || v.at.startsWith('rank ') ? 'skill' : v.at.replace(/ \d+$/, ''))))
  const unnamed = [...chains].filter((c) => (c === 'skill' ? row.skill?.[site.id] : row.talents?.[c]?.[site.id]) === undefined)
  return unnamed.length === 0 ? [...chains].join(', ') : undefined
}
