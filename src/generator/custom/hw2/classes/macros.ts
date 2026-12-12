/**
 * The SVAL preprocessor's block macros, as HW2's skill files use them, expanded
 * so a file parses as one tree:
 *
 *     %defblock SpawnPillar DELAY OFFSET
 *     <dict>… <int name="delay">%%DELAY%%</int> …</dict>
 *     %endblock
 *     …
 *     %block SpawnPillar 1000 "0 0"
 *
 * `%//` comment lines go too. Other directives (`%include`, `%if`) aren't in
 * HW2's player files and are an error, so a change on HW2's side shows.
 */

/** A `%block` line's arguments: words, or "quoted words". */
function argsOf(rest: string): string[] {
  const out: string[] = []
  for (const m of rest.matchAll(/"([^"]*)"|(\S+)/g)) out.push(m[1] ?? m[2])
  return out
}

/** Bounds nested expansion: HW2 nests blocks at most once. */
const MAX_DEPTH = 8

export function expandSvalMacros(text: string): string {
  const blocks = new Map<string, { params: string[]; body: string[] }>()
  const kept: string[] = []
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim()
    const def = /^%defblock\s+(\S+)(.*)$/.exec(t)
    if (def !== null) {
      const body: string[] = []
      for (i++; i < lines.length && lines[i].trim() !== '%endblock'; i++) body.push(lines[i])
      if (i >= lines.length) throw new Error(`%defblock ${def[1]} is never closed`)
      blocks.set(def[1], { params: argsOf(def[2]), body })
      continue
    }
    kept.push(lines[i])
  }
  const expand = (input: string[], depth: number): string[] => {
    if (depth > MAX_DEPTH) throw new Error('%block nesting too deep')
    const out: string[] = []
    for (const line of input) {
      const t = line.trim()
      if (t.startsWith('%//')) continue
      const use = /^%block\s+(\S+)(.*)$/.exec(t)
      if (use !== null) {
        const block = blocks.get(use[1])
        if (block === undefined) throw new Error(`%block ${use[1]} is never defined`)
        const args = argsOf(use[2])
        const body = block.body.map((l) => block.params.reduce((s, p, k) => s.split(`%%${p}%%`).join(args[k] ?? ''), l))
        out.push(...expand(body, depth + 1))
        continue
      }
      if (/^%[a-z]/i.test(t)) throw new Error(`unexpected directive: ${t}`)
      out.push(line)
    }
    return out
  }
  return expand(kept, 0).join('\n')
}
