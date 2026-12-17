import { fmtNum } from '../ae/sval'

/**
 * A skill tier's description with the numbers it echoes re-valued, for a tier
 * whose values changed: a stock tier edited in the Players tab or by a preset,
 * or a tier added past stock (a copy of the last one). Pure.
 *
 * Two forms are read:
 * - AE's own, a language key with arguments: `.wizdmg-udesc?curr-fireball-dmg=35&fireball-dmg=40`.
 *   An argument is the field of its own name, else the one field whose old
 *   value it shows; `curr-x` is that field one tier down.
 * - Literal text, as workshop class mods write it: "Increases bastard sword
 *   damage from 48 to 55." A number in it is the one changing field whose
 *   old value it shows, the tier below's ("from 48") or the tier's own
 *   ("to 55").
 *
 * A number can show a value as is, as a percentage (a chance, 0.1 → 10), in
 * seconds (a duration, 7000 → 7) or as what's left of 1 (a slow, 0.6 → 0.4),
 * and rounded (a regen of 2.85 shown as 2.8). A number that matches nothing,
 * or more than one field, keeps its text.
 */

export interface DescribedField {
  /** the bind or field name */
  name: string
  type: 'int' | 'float'
  /** what the description was written for, and what the tier now sets */
  stock: number
  value: number
  /** the same one tier down, where there is one */
  stockBefore?: number
  before?: number
}

type Show = (v: number) => number
const SHOWS: readonly Show[] = [(v) => v, (v) => v * 100, (v) => v / 1000, (v) => 1 - v]

/** Decimal places a number is written with. */
function decimalsOf(raw: string): number {
  const dot = raw.indexOf('.')
  return dot < 0 ? 0 : raw.length - dot - 1
}

/**
 * Whether `raw` shows `v`: equal, or equal to the precision `raw` is written
 * with when that is coarser (2.8 shows 2.85, never 2.9 or 2.75). A whole
 * number shows only a whole value.
 */
function shows(raw: string, v: number): boolean {
  const n = Number(raw)
  if (Math.abs(n - v) < 1e-6) return true
  const d = decimalsOf(raw)
  if (d === 0) return false
  return Math.abs(n - v) <= 0.5 * 10 ** -d + 1e-9
}

/** `v` written like `raw`: to `raw`'s precision when `raw` was rounded, else as is. */
function write(raw: string, v: number, exact: boolean, type: 'int' | 'float'): string {
  if (!exact) return fmtNum(Number(v.toFixed(decimalsOf(raw))))
  return type === 'int' && Number.isInteger(v) ? String(v) : fmtNum(Math.round(v * 1000) / 1000)
}

interface Found {
  field: DescribedField
  show: Show
  /** the tier below's value, not the tier's own */
  before: boolean
}

/** The one field and way a number shows an old value, or nothing. */
function find(raw: string, fields: readonly DescribedField[], opts: { name?: string; before?: boolean }): Found | undefined {
  const order = (f: DescribedField): Array<boolean> => (opts.before === undefined ? [true, false] : [opts.before]).filter((b) => !b || f.stockBefore !== undefined)
  if (opts.name !== undefined) {
    const own = fields.find((f) => f.name === opts.name)
    if (own !== undefined) {
      for (const before of order(own)) {
        const show = SHOWS.find((s) => shows(raw, s(before ? own.stockBefore! : own.stock)))
        if (show !== undefined) return { field: own, show, before }
      }
    }
  }
  for (const show of SHOWS) {
    const hits: Found[] = []
    for (const f of fields) for (const before of order(f)) if (shows(raw, show(before ? f.stockBefore! : f.stock))) hits.push({ field: f, show, before })
    if (hits.length === 1) return hits[0]
    if (hits.length > 1) return undefined
  }
  return undefined
}

function newText(raw: string, found: Found): string | undefined {
  const { field, show, before } = found
  const old = before ? field.stockBefore! : field.stock
  const now = before ? field.before : field.value
  if (now === undefined || now === old) return undefined
  return write(raw, show(now), Math.abs(Number(raw) - show(old)) < 1e-6, field.type)
}

/**
 * A number split across elements, as Hammerwatch 2's classes write it
 * (`dagger-dmg` and `dagger-dmg__poison`, custom/hw2/classes): one field for
 * its parts' total, which is what their text shows ("Damage: 38" for 19 and
 * 19). Only where the parts are all there, one tier down too, or not at all.
 */
function elementTotals(fields: readonly DescribedField[]): DescribedField[] {
  const out: DescribedField[] = []
  for (const base of fields) {
    if (base.name.includes('__')) continue
    const parts = [base, ...fields.filter((f) => f.name.startsWith(`${base.name}__`))]
    if (parts.length < 2) continue
    const sum = (pick: (f: DescribedField) => number | undefined): number | undefined => {
      const vs = parts.map(pick)
      return vs.every((v) => v !== undefined) ? (vs as number[]).reduce((a, b) => a + b, 0) : undefined
    }
    out.push({
      name: `${base.name}__total`,
      type: parts.every((f) => f.type === 'int') ? 'int' : 'float',
      stock: sum((f) => f.stock)!,
      value: sum((f) => f.value)!,
      stockBefore: sum((f) => f.stockBefore),
      before: sum((f) => f.before)
    })
  }
  return out
}

export function revalueDescription(text: string, fields: readonly DescribedField[]): string {
  if (fields.length === 0) return text
  const q = text.indexOf('?')
  if (text.startsWith('.') && q > 0) {
    const args = new Map([...text.slice(q + 1).matchAll(/([\w.-]+)=([^&\s]*)/g)].map((m) => [m[1], m[2]]))
    return text.replace(/([?&])([\w.-]+)=([^&\s]*)/g, (whole, delim: string, key: string, raw: string) => {
      if (raw === '' || Number.isNaN(Number(raw))) return whole
      const curr = key.startsWith('curr-')
      const base = curr ? key.slice(5) : key
      // the field is found from the argument that shows the tier's own value, where there is one
      const own = args.get(base)
      const field = own !== undefined && own !== '' && !Number.isNaN(Number(own)) ? find(own, fields, { name: base, before: false })?.field : undefined
      let found: Found | undefined
      if (field !== undefined) {
        const old = curr ? field.stockBefore : field.stock
        const show = old === undefined ? undefined : SHOWS.find((s) => shows(raw, s(old)))
        found = show === undefined ? undefined : { field, show, before: curr }
      } else found = find(raw, fields, { name: base, before: curr })
      if (found === undefined) return whole
      const v = newText(raw, found)
      return v === undefined ? whole : `${delim}${key}=${v}`
    })
  }
  // literal text: only the fields that changed are looked for
  const all = [...fields, ...elementTotals(fields)]
  const changed = all.filter((f) => f.value !== f.stock || (f.before !== undefined && f.before !== f.stockBefore))
  if (changed.length === 0) return text
  return text.replace(/(?<![\w.])\d+(?:\.\d+)?(?![\w.]*\d)/g, (raw) => {
    const found = find(raw, all, {})
    if (found === undefined || !changed.includes(found.field)) return raw
    return newText(raw, found) ?? raw
  })
}
