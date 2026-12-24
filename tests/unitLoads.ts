/**
 * What AE looks for when it loads a carried unit, and whether it's there.
 *
 * The copier decides file by file; the game reads a unit whole. It pastes in
 * every `%include`, follows `%define` / `%if`, writes a `%defblock` out
 * where a `%block` calls it, applies `%replace`, and then looks for each path
 * the result names: a relative one beside the unit itself, wherever the text
 * came from. One missing texture is an error box and no level
 * ("Couldn't find texture hw2/doodads/ledges/___water/clear.png",
 * 2026-12-23), so this reads the shipped files the same way.
 */
import type { CopiedFile, CopySource } from '../src/main/custom/copyPlan'
import { extractRefs, maskComments, resolveRelative } from '../src/main/custom/refs'

const LOADED = /\.(?:unit|tileset|effect|env)$/
/** Set by the game itself; `EDITOR` is not. */
const GAME_DEFINES = ['GAME', 'DIFF_NORMAL']
const MAX_DEPTH = 16

/** `A`, `!A`, `A && B`, `A || B`. */
function holds(cond: string, defined: ReadonlySet<string>): boolean {
  return cond.split('||').some((any) =>
    any.split('&&').every((t) => {
      const name = t.trim()
      return name.startsWith('!') ? !defined.has(name.slice(1).trim()) : defined.has(name)
    })
  )
}

/** Every path the shipped files name once loaded that is in neither the scenario nor AE, with the file that needs it. */
export function brokenLoads(files: readonly CopiedFile[], ae: Pick<CopySource, 'has' | 'read'>): string[] {
  const dec = new TextDecoder()
  const shipped = new Map(files.map((f) => [f.path, f]))
  const texts = new Map<string, string[] | null>()
  const linesOf = (path: string): string[] | null => {
    let lines = texts.get(path)
    if (lines === undefined) {
      const f = shipped.get(path) ?? ae.read(path)
      lines = f === null ? null : maskComments(dec.decode(f.data)).split(/\r?\n/)
      texts.set(path, lines)
    }
    return lines
  }
  const out = new Set<string>()
  for (const { path: root } of files) {
    if (!LOADED.test(root)) continue
    const defined = new Set(GAME_DEFINES)
    const macros: Array<[string, string]> = []
    const text: string[] = []
    const blocks = new Map<string, { args: string[]; lines: string[] }>()
    const paste = (path: string, depth: number): void => {
      const lines = depth > MAX_DEPTH ? null : linesOf(path)
      if (lines === null) out.add(`${root}: ${path}`)
      else run(lines, depth)
    }
    const run = (lines: readonly string[], depth: number): void => {
      let filling: string[] | null = null
      // each open %if: whether its branch is live, and whether one was already taken
      const open: Array<{ live: boolean; taken: boolean }> = []
      for (const line of lines) {
        const [, word, rest] = /^\s*%(\w+)\s*(.*?)\s*$/.exec(line) ?? []
        if (filling !== null) {
          if (word === 'endblock') filling = null
          else filling.push(line)
          continue
        }
        const outer = open.slice(0, -1).every((o) => o.live)
        const top = open[open.length - 1]
        if (word === 'if') {
          const yes = holds(rest, defined)
          open.push({ live: yes, taken: yes })
        } else if (word === 'elif' && top !== undefined) {
          top.live = !top.taken && holds(rest, defined)
          top.taken ||= top.live
        } else if (word === 'else' && top !== undefined) {
          top.live = !top.taken
          top.taken = true
        } else if (word === 'endif') open.pop()
        else if (!outer || top?.live === false) continue
        else if (word === 'define') defined.add(rest.split(/\s/)[0])
        else if (word === 'defblock') {
          const [name, ...args] = rest.split(/\s+/)
          blocks.set(name, { args, lines: (filling = []) })
        } else if (word === 'block') {
          const [name, ...given] = (rest.match(/"[^"]*"|\S+/g) ?? []).map((a) => a.replace(/"/g, ''))
          const b = blocks.get(name)
          if (b !== undefined && depth < MAX_DEPTH) run(b.lines.map((l) => b.args.reduce((t, a, i) => t.split(`%%${a}%%`).join(given[i] ?? ''), l)), depth + 1)
        } else if (word === 'include') paste(rest.replace(/"/g, ''), depth + 1)
        else if (word === 'replace') {
          const m = /^(?:"([^"]*)"|(\S+))\s*(?:"([^"]*)"|(.*))$/.exec(rest)
          if (m !== null) macros.push([m[1] ?? m[2], m[3] ?? m[4] ?? ''])
        } else if (word === undefined) text.push(line)
      }
    }
    paste(root, 0)
    let whole = text.join('\n')
    for (const [from, to] of macros) if (from !== '') whole = whole.split(from).join(to)
    const dir = root.slice(0, root.lastIndexOf('/'))
    for (const ref of extractRefs(whole)) {
      const at = ref.relative ? resolveRelative(dir, ref.path) : ref.path
      if (at === null || (!shipped.has(at) && !ae.has(at))) out.add(`${root}: ${at ?? ref.path}`)
    }
  }
  return [...out].sort()
}
