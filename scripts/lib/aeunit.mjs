// Loads AE `.unit` files for the dev tools: runs the asset preprocessor
// (%include / %define / %replace / %if-%elif-%else-%endif), then extracts a
// scene's sprites and collision rects. Not a full engine port — enough
// to draw a level's doodads where the game would and to read their footprints.
import fs from 'node:fs'
import path from 'node:path'

export function findAeAssets() {
  const root = process.env.HWAE_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch Anniversary Edition'
  const dirs = fs.existsSync(root) ? fs.readdirSync(root).filter((d) => /^unpacked_assets_\d+$/.test(d)) : []
  dirs.sort((a, b) => Number(b.split('_').pop()) - Number(a.split('_').pop()))
  return { root, assets: dirs.length > 0 ? path.join(root, dirs[0]) : null }
}

/**
 * Hammerwatch 2's newest `unpacked_assets_*` (HW2_ROOT, or the default Steam
 * path), for the `hw2/` paths a scenario ships HW2 files under; null without it.
 */
export function findHw2Assets() {
  const root = process.env.HW2_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch 2'
  const dirs = fs.existsSync(root) ? fs.readdirSync(root).filter((d) => /^unpacked_assets_\d+$/.test(d)) : []
  dirs.sort((a, b) => Number(b.split('_').pop()) - Number(a.split('_').pop()))
  return dirs.length > 0 ? path.join(root, dirs[0]) : null
}

const HW2 = 'hw2/'

/** The file an asset path names: AE's under `assets`, an `hw2/` one in Hammerwatch 2's extract. */
export function assetFile(assets, rel) {
  if (rel.startsWith(HW2)) {
    const hw2 = findHw2Assets()
    return hw2 === null ? path.join(assets, rel) : path.join(hw2, rel.slice(HW2.length))
  }
  return path.join(assets, rel)
}

function evalCond(expr, defs) {
  // symbols, !, &&, || — no parentheses in practice
  return expr.split('||').some((orPart) =>
    orPart.split('&&').every((term) => {
      const t = term.trim()
      return t.startsWith('!') ? !defs.has(t.slice(1).trim()) : defs.has(t)
    })
  )
}

export function preprocess(assets, rel, defs = new Set(), replaces = new Map(), depth = 0) {
  if (depth > 12) return ''
  let text
  try { text = fs.readFileSync(path.join(assets, rel), 'utf8') } catch { return '' }
  const out = []
  const stack = [] // {active, taken}
  const active = () => stack.every((s) => s.active)
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line.startsWith('%//')) continue
    const m = /^%(\w+)\s*(.*)$/.exec(line)
    if (m) {
      const [, dir, arg] = m
      if (dir === 'if') { const on = active() && evalCond(arg, defs); stack.push({ active: on, taken: on, parent: active() }); continue }
      if (dir === 'elif') { const s = stack[stack.length - 1]; if (!s) continue; const on = s.parent && !s.taken && evalCond(arg, defs); s.active = on; s.taken ||= on; continue }
      if (dir === 'else') { const s = stack[stack.length - 1]; if (!s) continue; s.active = s.parent && !s.taken; s.taken = true; continue }
      if (dir === 'endif') { stack.pop(); continue }
      if (!active()) continue
      if (dir === 'define') { defs.add(arg.split(/\s+/)[0]); continue }
      if (dir === 'replace') {
        // `%replace "0 -10" "0 6"`: a quoted argument may hold spaces (the cliff sets)
        const [a, b = ''] = [...arg.matchAll(/"([^"]*)"|(\S+)/g)].map((t) => t[1] ?? t[2])
        if (a !== undefined) replaces.set(a, b)
        continue
      }
      if (dir === 'include') {
        // quoted or bare: `%include "a.inc"`, `%include doodads/carpeting/carpet_base.inc`,
        // and the cliff sets' unclosed `%include "doodads/cliffs/s_32.inc`
        const inc = /"([^"]+)"/.exec(arg) ?? /^"?([^"\s]+)/.exec(arg)
        if (inc) out.push(preprocess(assets, inc[1], defs, replaces, depth + 1))
        continue
      }
      continue
    }
    if (!active()) continue
    let l = rawLine
    for (const [a, b] of replaces) l = l.split(a).join(b)
    out.push(l)
  }
  return out.join('\n')
}

function attrs(s) {
  const o = {}
  for (const m of s.matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)) o[m[1]] = m[2]
  return o
}

// split <scene ...>...</scene> blocks at the top level of <scenes>
function scenes(xml) {
  const res = []
  const re = /<scene\b([^>]*?)(\/?)>/g
  let m
  while ((m = re.exec(xml)) !== null) {
    if (m[2] === '/') continue // <scene src=.../> reference inside a scene
    const a = attrs(m[1])
    // find matching </scene>
    let depth = 1, i = re.lastIndex
    const tagRe = /<(\/?)scene\b([^>]*?)(\/?)>/g
    tagRe.lastIndex = i
    let t
    while (depth > 0 && (t = tagRe.exec(xml)) !== null) {
      if (t[3] === '/') continue
      depth += t[1] === '/' ? -1 : 1
    }
    const body = xml.slice(i, t ? t.index : xml.length)
    res.push({ name: a.name ?? '', attrs: a, body })
    re.lastIndex = t ? tagRe.lastIndex : xml.length
  }
  return res
}

const cache = new Map()

/**
 * { sprites:[{texture, ox, oy, frame:[x,y,w,h], layer}], rects:[[x,y,w,h]],
 *   shapes:{rects:[[x,y,w,h]], polygons:[[[x,y],…]], circles:[[x,y,r]]}, unitLayer }
 *
 * `scene` picks a named scene (a unit's `start` state); without one, or when
 * the unit has no such scene, the default scene.
 */
export function loadUnit(assets, unitPath, scene) {
  if (unitPath.startsWith(HW2)) {
    // a Hammerwatch 2 unit shipped under `hw2/`: read from HW2's extract, its
    // textures named under the prefix again so assetFile finds them there
    const hw2 = findHw2Assets()
    if (hw2 === null) return loadUnit(assets, unitPath.slice(HW2.length), scene)
    const u = loadUnit(hw2, unitPath.slice(HW2.length), scene)
    return { ...u, sprites: u.sprites.map((s) => ({ ...s, texture: HW2 + s.texture })) }
  }
  const key = `${assets}|${scene === undefined ? unitPath : `${unitPath}#${scene}`}`
  if (cache.has(key)) return cache.get(key)
  const xml = preprocess(assets, unitPath)
  const unitTag = /<unit\b([^>]*)>/.exec(xml)
  const unitLayer = unitTag ? Number(attrs(unitTag[1]).layer ?? 0) : 0
  const all = scenes(xml)
  const byName = new Map(all.map((s) => [s.name, s]))
  const scenesTag = /<scenes\b([^>]*)>/.exec(xml)
  const sa = scenesTag ? attrs(scenesTag[1]) : {}
  // `<scenes default="1 2 3">` lists the looks a unit takes one of at random: the first stands for all
  const first = (names) => (names ?? '').split(/\s+/).map((n) => byName.get(n)).find((s) => s !== undefined)
  let pick = (scene !== undefined ? byName.get(scene) : undefined) ?? all.find((s) => s.name === '') ?? first(sa.default) ?? first(sa.start) ?? first(sa.on) ?? byName.get('default') ?? byName.get('default-1') ?? all.find((s) => s.name !== 'shared') ?? all[0]
  const expand = (body, depth = 0) => {
    if (depth > 4) return body
    return body.replace(/<scene\s+src="([^":]+)"\s*\/>/g, (_, n) => (byName.has(n) ? expand(byName.get(n).body, depth + 1) : ''))
  }
  const body = pick ? expand(pick.body) : ''
  const dir = path.posix.dirname(unitPath)
  const sprites = []
  for (const m of body.matchAll(/<sprite\b([^>]*)>([\s\S]*?)<\/sprite>/g)) {
    const a = attrs(m[1])
    const fr = /<frame[^>]*>\s*([-\d]+)\s+([-\d]+)\s+([-\d]+)\s+([-\d]+)\s*<\/frame>/.exec(m[2])
    if (!fr || !a.texture) continue
    const [ox, oy] = (a.origin ?? '0 0').split(/\s+/).map(Number)
    let tex = a.texture
    if (tex.startsWith('./') || tex.startsWith('../')) tex = path.posix.normalize(path.posix.join(dir, tex))
    sprites.push({ texture: tex, ox, oy, frame: fr.slice(1, 5).map(Number), layer: Number(a.layer ?? 0) + Number(a.ulayer ?? 0) / 1000, material: a.material ?? '' })
  }
  const rects = []
  // every solid collision shape as a rect [x, y, w, h]: polygons and circles by
  // their bounding box (for drawing); sensor shapes (a pickup's trigger circle)
  // block nothing. `shapes` holds the same shapes exactly, for the closure check.
  const shapes = { rects: [], polygons: [], circles: [] }
  const sensor = (tagAttrs) => attrs(tagAttrs).sensor === 'true'
  for (const m of body.matchAll(/<collision\b[^>]*>([\s\S]*?)<\/collision>/g)) {
    for (const r of m[1].matchAll(/<rect\b([^>]*)>\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*<\/rect>/g)) {
      if (sensor(r[1])) continue
      rects.push(r.slice(2, 6).map(Number))
      shapes.rects.push(r.slice(2, 6).map(Number))
    }
    for (const p of m[1].matchAll(/<polygon\b([^>]*)>([\s\S]*?)<\/polygon>/g)) {
      if (sensor(p[1])) continue
      // a polygon's `offset` moves every point, as `_stairs`' two walls use it
      const [px, py] = (attrs(p[1]).offset ?? '0 0').split(/\s+/).map(Number)
      const pts = [...p[2].matchAll(/<point>\s*([-\d.]+)\s+([-\d.]+)\s*<\/point>/g)].map((q) => [Number(q[1]) + px, Number(q[2]) + py])
      if (pts.length === 0) continue
      const xs = pts.map(([x]) => x), ys = pts.map(([, y]) => y)
      rects.push([Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)])
      shapes.polygons.push(pts)
    }
    for (const c of m[1].matchAll(/<circle\b([^>]*)\/?>/g)) {
      const a = attrs(c[1])
      if (a.sensor === 'true') continue
      const r = Number(a.radius ?? 0)
      const [ox, oy] = (a.offset ?? '0 0').split(/\s+/).map(Number)
      if (r <= 0) continue
      rects.push([ox - r, oy - r, 2 * r, 2 * r])
      shapes.circles.push([ox, oy, r])
    }
  }
  const res = { sprites, rects, shapes, unitLayer }
  cache.set(key, res)
  return res
}
