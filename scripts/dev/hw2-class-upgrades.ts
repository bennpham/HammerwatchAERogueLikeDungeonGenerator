/**
 * Lists every upgrade the 20 HW2 builds sell (each skill's talents and their
 * levels, once per talent id), with the script classes it uses and, for each,
 * the keys it sets that the class's script never reads. A key no script reads
 * does nothing in AE; an upgrade whose every key is such does nothing at all.
 *
 *   node scripts/run-ts.mjs scripts/dev/hw2-class-upgrades.ts [--json <file>]
 *
 * The class's script: AE's (`unpacked_assets_66/scripts`), else HW2's, which the
 * copy carries. The keys a script reads: the quoted names its `GetParam*` and
 * `Load*` calls name, through its whole base-class chain.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseSval } from '../../src/generator/ae/sval'
import type { SvalNode } from '../../src/generator/ae/sval'
import { buildHw2ClassMod, parseLang, variantSkillPath } from '../../src/generator/custom/hw2/classes/build'
import { HW2_CLASS_BASES, HW2_VARIANTS } from '../../src/generator/custom/hw2/classes/variants'
import type { Hw2ClassId } from '../../src/generator/custom/hw2/classes/variants'
import { hw2Sources } from '../../src/main/custom/hw2/detect'
import { stockSource } from '../../src/main/stockAssets'

const HW2_ROOT = process.env.HW2_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch 2'
const AE_ROOT = process.env.AE_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch Anniversary Edition'
const AE_SCRIPTS = join(AE_ROOT, 'unpacked_assets_66', 'scripts')
const HW2_SCRIPTS = join(HW2_ROOT, 'unpacked_assets_137', 'scripts')

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) walkFiles(p, out)
    else if (p.endsWith('.as')) out.push(p)
  }
  return out
}

interface ClassDef {
  base: string | null
  reads: Set<string>
}

/** Every script class of a game: its base and the param names its body reads. */
function scanScripts(root: string): Map<string, ClassDef> {
  const defs = new Map<string, ClassDef>()
  for (const f of walkFiles(root)) {
    const text = readFileSync(f, 'utf8')
    const ns = /^\s*namespace\s+(\w+)/m.exec(text)?.[1]
    const re = /\bclass\s+(\w+)\s*(?::\s*([\w:]+))?[^{;]*\{/g
    const starts = [...text.matchAll(re)]
    starts.forEach((m, i) => {
      const body = text.slice(m.index!, i + 1 < starts.length ? starts[i + 1].index! : text.length)
      const reads = new Set<string>()
      for (const r of body.matchAll(/(?:GetParam\w*|Load\w*|GetParamArray)\s*\([^;]*?"([\w-]+)"/g)) reads.add(r[1])
      for (const r of body.matchAll(/"([a-z][\w-]*)"/g)) reads.add(r[1])
      const def: ClassDef = { base: m[2]?.replace(/^.*::/, '') ?? null, reads }
      // a namespaced class (WorldScript::PlaySound) never shadows the global one of its name
      if (ns === undefined) defs.set(m[1], def)
      else {
        defs.set(`${ns}::${m[1]}`, def)
        if (!defs.has(m[1])) defs.set(m[1], def)
      }
    })
  }
  return defs
}

/** Keys AE's and HW2's shared loaders read for every modifier, action and effect (conditions, targets). */
function genericReads(root: string): Set<string> {
  const out = new Set(['conditional', 'conditionals'])
  for (const rel of ['Behaviors/Actors/Modifiers/Modifiers.as', 'Behaviors/Actions/IAction.as', 'Utils/Conditional.as']) {
    let text: string
    try {
      text = readFileSync(join(root, rel), 'utf8')
    } catch {
      continue
    }
    for (const r of text.matchAll(/GetParam\w*\s*\([^;]*?"([\w-]+)"/g)) out.add(r[1])
  }
  return out
}

const ae = scanScripts(AE_SCRIPTS)
const hw2 = scanScripts(HW2_SCRIPTS)
const GENERIC = new Set([...genericReads(AE_SCRIPTS), ...genericReads(HW2_SCRIPTS)])

function readsOf(cls: string): { game: 'ae' | 'hw2' | 'none'; reads: Set<string> } {
  const short = cls.replace(/^.*::/, '')
  const table = ae.has(cls) || ae.has(short) ? ae : hw2.has(cls) || hw2.has(short) ? hw2 : null
  if (table === null) return { game: 'none', reads: new Set() }
  const reads = new Set<string>()
  let def = table.get(cls) ?? table.get(short)
  for (let i = 0; def !== undefined && i < 12; i++) {
    for (const r of def.reads) reads.add(r)
    def = def.base === null ? undefined : table.get(def.base)
  }
  return { game: table === ae ? 'ae' : 'hw2', reads }
}

const STRUCTURAL = new Set(['class', 'binds', 'modifiers', 'effects', 'actions', 'skill', 'upgrades', 'name', 'description', 'icon', 'id', 'category', 'cost', 'lvl', 'skill-cost', 'starting-level', 'tier', 'required-skills', 'type', 'tags', 'skill-tags'])

interface Finding {
  cls: string
  game: string
  dead: string[]
}

/** Each class dict inside a node, with the keys it sets that its script never reads. */
function findings(node: SvalNode, out: Finding[] = []): Finding[] {
  const cls = node.children.find((c) => c.name === 'class')?.text.trim()
  if (cls !== undefined && node.tag === 'dict') {
    const { game, reads } = readsOf(cls)
    const keys = node.children.map((c) => c.name).filter((k): k is string => k !== undefined && !STRUCTURAL.has(k))
    const dead = keys.filter((k) => !GENERIC.has(k) && !reads.has(k) && !reads.has(k.replace(/-bind$/, '')))
    out.push({ cls, game, dead })
  }
  for (const c of node.children) findings(c, out)
  return out
}

const hw2Src = hw2Sources(HW2_ROOT)!
const stock = stockSource(AE_ROOT)!
const dec = new TextDecoder()
const sources = {
  read: (p: string) => {
    const f = hw2Src.primary.read(p)
    return f === null ? null : dec.decode(f.data)
  },
  lang: parseLang(readFileSync(join(HW2_ROOT, 'res', 'language', 'english', 'skills.lang'), 'utf8')),
  aeClasses: stock.read('players/classes.sval') ?? '',
  aeColors: stock.read('players/colors.sval') ?? '',
  aeRead: (p: string) => stock.read(p)
}
const builds = new Map((Object.keys(HW2_CLASS_BASES) as Hw2ClassId[]).map((b) => [b, buildHw2ClassMod(b, sources)]))
const text = (n: SvalNode | undefined, k: string): string => n?.children.find((c) => c.name === k)?.text.trim() ?? ''
const get = (n: SvalNode | undefined, k: string): SvalNode | undefined => n?.children.find((c) => c.name === k)

const rows: Array<Record<string, unknown>> = []
const seen = new Set<string>()
for (const v of HW2_VARIANTS) {
  for (const stem of [v.attack, ...v.actives, ...v.passives]) {
    const root = parseSval(builds.get(v.base)!.overlay.get(variantSkillPath(v, stem))!)
    for (const t of get(root, 'modifier-skills')?.children ?? []) {
      const id = text(t, 'id')
      if (id.endsWith('_rank') || seen.has(id)) continue
      seen.add(id)
      const f = findings(t)
      rows.push({ base: v.base, stem, id, name: text(t, 'name'), description: text(t, 'description'), builds: HW2_VARIANTS.filter((w) => [w.attack, ...w.actives, ...w.passives].includes(stem)).map((w) => w.id), classes: f })
    }
  }
}
const at = process.argv.indexOf('--json')
if (at >= 0) writeFileSync(process.argv[at + 1], JSON.stringify(rows, null, 1))
for (const r of rows) {
  const f = r.classes as Finding[]
  const flags = f.filter((x) => x.game === 'none' || x.dead.length > 0).map((x) => `${x.cls}${x.game === 'none' ? ' (no script)' : ''}${x.dead.length > 0 ? ` unread: ${x.dead.join(' ')}` : ''}`)
  console.log(`${r.base} ${r.id} "${r.name}": ${r.description}`)
  console.log(`    ${f.map((x) => x.cls).join(', ')}`)
  if (flags.length > 0) console.log(`    !! ${flags.join('; ')}`)
}
console.log(`${rows.length} upgrades`)
