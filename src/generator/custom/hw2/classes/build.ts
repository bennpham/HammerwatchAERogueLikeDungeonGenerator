/**
 * A Hammerwatch 2 class's build variants as one AE class mod's files. Pure:
 * the caller reads HW2's and AE's files and passes the text.
 *
 * The result has three parts:
 * - `overlay`: translated HW2 files (skills, and the units whose damage or
 *   element changed), at HW2 paths, that the copy (main's `hw2CopyPlan`) reads
 *   over HW2's own; it carries them under `hw2/` with everything they use;
 * - `roots`: the `hw2/` paths that copy starts from;
 * - `files`: the class and colour files, shipped as they are at AE's paths
 *   (`players/classes_hw2_wizard.sval`), since AE finds class files there.
 */
import { parseSval, writeSvalNode } from '../../../ae/sval'
import type { SvalNode } from '../../../ae/sval'
import { hw2Body as hw2BodyAt, hw2ClassOf } from '../../../players/presets'
import { bakeSummons } from './summons'
import { translateBuffs, translateSkill, translateUnit } from './translate'
import type { BindScale, Hand, Hw2Lang, ShopColumn } from './translate'
import { HW2_AE_SKILLS, HW2_CLASS_BASES, HW2_SKILL_TWEAKS, hw2ClassModId, hw2VariantClassId, hw2VariantsOf } from './variants'
import type { Hw2ClassId, Hw2Variant, WeaponDamage } from './variants'

export interface Hw2ClassSources {
  /** a HW2 text file by path (`players/wizard/skills/wiz_meteor.sval`), or null */
  read(path: string): string | null
  /** HW2's English `skills.lang` */
  lang: Hw2Lang
  /** AE's `players/classes.sval` */
  aeClasses: string
  /** AE's `players/colors.sval` */
  aeColors: string
  /** an AE text file by path (the twin's misc skills, which each build gets a copy of) */
  aeRead(path: string): string | null
}

export interface Hw2ClassModBuild {
  modId: string
  overlay: Map<string, string>
  roots: string[]
  files: Array<{ path: string; text: string }>
  notes: string[]
}

/** `<string name="k">text</string>` lines of a `.lang` file, by key. */
export function parseLang(text: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const m of text.matchAll(/<string name="([^"]+)">([\s\S]*?)<\/string>/g)) {
    out.set(m[1], m[2].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'))
  }
  return out
}

export const HW2_PREFIX = 'hw2/'

/** Where a variant's copy of a HW2 skill sits (HW2-relative): its stem unique across the mod. */
export function variantSkillPath(v: Hw2Variant, stem: string): string {
  return `players/${v.base}/skills/${v.id}/${stem}_${v.id}.sval`
}

/** The class's weapons, the main hand turned to the build's element (its damage summed). */
export function weaponsOf(v: Hw2Variant): Record<Hand, WeaponDamage> {
  const base = HW2_CLASS_BASES[v.base]
  const total = base.mainhand.reduce((n, w) => n + w.damage, 0)
  return { main: v.element === undefined ? base.mainhand : [{ element: v.element, damage: total }], off: base.offhand }
}

/**
 * The build's HW2 stats at level 1, which its stat-based damage is made flat
 * against: the class's base strength, dexterity and intelligence
 * (players/presets.ts HW2_CLASSES), and level 1.
 */
export function statsOf(v: Hw2Variant): Record<string, number> {
  const [str, dex, int] = hw2ClassOf(hw2ClassModId(v.base))!.attributes
  return { str, dex, int, lvl: 1 }
}

/**
 * What a class's HW2 starting weapons give besides their damage
 * (`tweak/items/equipment/equipment_start.inc`) that a build still needs: the
 * most Soul Essence the warlock's orb holds (`Modifiers::ModifyStack`). AE
 * classes equip nothing, so the build's dash carries it (translate.ts
 * `extraModifiers`). The paladin's shield block isn't carried: its builds own
 * AE's own block instead (variants.ts `HW2_AE_SKILLS`, the user 2026-12-01).
 */
export function startingItemModifiers(itemsText: string | null, base: Hw2ClassId): SvalNode[] {
  if (itemsText === null) return []
  const items = parseSval(`<array>${itemsText}</array>`)
  const out: SvalNode[] = []
  for (const hand of ['mainhand', 'offhand']) {
    const item = items.children.find((d) => d.children.some((c) => c.name === 'id' && c.text.trim() === `start_${hand}_${base}`))
    for (const m of item?.children.find((c) => c.name === 'modifiers')?.children ?? []) {
      const cls = m.children.find((c) => c.name === 'class')?.text.trim()
      if (cls !== 'Modifiers::ModifyStack') continue
      // its text is the item's tooltip, a key AE lacks
      out.push({ ...m, children: m.children.filter((c) => c.name !== 'description') })
    }
  }
  return out
}

/** HW2's `players/<class>/…` unit and include paths a text names. */
function classUnitRefs(text: string, base: Hw2ClassId): string[] {
  const re = new RegExp(`players/${base}/[\\w/.-]+?\\.(?:unit|inc)\\b`, 'g')
  return [...new Set([...text.matchAll(re)].map((m) => m[0]))].sort()
}

/** Bounds the unit walk; a class's skills fire a few dozen units. */
const MAX_UNITS = 400

/** A translated unit's path: beside the original, so its relative references still hold. */
function unitCopyPath(path: string, tag: string): string {
  return path.replace(/\.(unit|inc)$/, `__${tag}.$1`)
}

function renamePaths(text: string, renames: ReadonlyMap<string, string>): string {
  if (renames.size === 0) return text
  return text.replace(/players\/[\w/.-]+?\.(?:unit|inc)\b/g, (p) => renames.get(p) ?? p)
}

/** One AE class dict for a variant. */
function classDict(v: Hw2Variant, skills: string[], body: SvalNode, twin: SvalNode | undefined): SvalNode {
  const s = (tag: string, name: string, text: string): SvalNode => ({ tag, name, text, children: [] })
  const num = (name: string): string => body.children.find((c) => c.name === name)?.text.trim() ?? '0'
  const base = HW2_CLASS_BASES[v.base]
  const kids: SvalNode[] = [s('string', 'id', hw2VariantClassId(v)), s('string', 'unit', `${HW2_PREFIX}players/${v.base}/${v.base}.unit`)]
  const icon = twin?.children.find((c) => c.name === 'icon')
  if (icon !== undefined) kids.push(icon)
  kids.push({ tag: 'array', name: 'skills', text: '', children: skills.map((p) => ({ tag: 'string', text: p, children: [] })) })
  for (const k of ['base-str', 'base-dex', 'base-int', 'level-str', 'level-dex', 'level-int']) kids.push(s('int', k, '0'))
  // HW2's level-1 body, its strength and intelligence counted in (players/presets.ts hw2Body)
  const own = hw2BodyAt(hw2ClassOf(hw2ClassModId(v.base))!, 1)
  kids.push(s('int', 'base-health', String(own.maxHealth)), s('int', 'base-mana', String(own.maxMana)), s('int', 'base-stamina', '1'))
  for (const k of ['level-health', 'level-mana', 'level-stamina']) kids.push(s('int', k, '0'))
  kids.push(s('float', 'base-health-regen', num('base-health-regen')), s('float', 'base-mana-regen', String(own.manaRegen)), s('float', 'base-stamina-regen', '0'))
  for (const k of ['level-health-regen', 'level-mana-regen', 'level-stamina-regen']) kids.push(s('float', k, '0'))
  kids.push(s('string', 'name', `HW2 ${base.label} - ${v.label}`))
  return { tag: 'dict', text: '', children: kids }
}

/** A class's dict in HW2's `players/classes.inc` (its `%defblock Wizard`). */
function hw2Body(classesInc: string, label: string): SvalNode {
  const m = new RegExp(`%defblock ${label}\\s*\\r?\\n([\\s\\S]*?)%endblock`).exec(classesInc)
  if (m === null) throw new Error(`players/classes.inc has no ${label}`)
  return parseSval(m[1].replace(/^\s*%\/\/.*$/gm, ''))
}

/** A loader file's list: what follows its `<loader>` line, less `%//` comments. */
function loaderList(text: string): SvalNode {
  return parseSval(text.replace(/<loader[^>]*>[^<]*<\/loader>/, '').replace(/^\s*%\/\/.*$/gm, ''))
}

function aeClassDict(aeClasses: string, id: string): SvalNode | undefined {
  const list = loaderList(aeClasses)
  return list.children.find((d) => d.children.some((c) => c.name === 'id' && c.text.trim() === id))
}

export function buildHw2ClassMod(base: Hw2ClassId, src: Hw2ClassSources, variants: readonly Hw2Variant[] = hw2VariantsOf(base)): Hw2ClassModBuild {
  const cls = HW2_CLASS_BASES[base]
  const notes: string[] = []
  const overlay = new Map<string, string>()
  const read = (path: string): string => {
    const t = src.read(path)
    if (t === null) throw new Error(`Hammerwatch 2 has no ${path}`)
    return t
  }
  const body = hw2Body(read('players/classes.inc'), cls.label)
  const twin = aeClassDict(src.aeClasses, cls.aeTwin)
  if (twin === undefined) notes.push(`AE has no ${cls.aeTwin} class to take misc skills, icon and colours from`)
  const twinSkills = (twin?.children.find((c) => c.name === 'skills')?.children ?? []).map((c) => c.text.trim())
  // AE's classes list six class skills, then the misc and shared ones
  const aeExtras = twinSkills.slice(6)
  const startItemMods = startingItemModifiers(src.read('tweak/items/equipment/equipment_start.inc'), base)

  const classDicts: SvalNode[] = []
  /** files shipped as they are: each build's copies of AE's misc skills */
  const ownFiles: Array<{ path: string; text: string }> = []
  for (const v of variants) {
    if (v.base !== base) throw new Error(`variant ${v.id} is a ${v.base}, not a ${base}`)
    const weapons = weaponsOf(v)
    const stats = statsOf(v)
    const tag = weapons.main.map((w) => w.element).join('_') || 'none'
    const stems = [v.attack, ...v.actives, ...v.passives, ...(v.extra ?? [])]
    const texts = stems.map((stem) => read(`players/${base}/skills/${stem}.sval`))

    // the units the skills fire, walked; those whose damage or visual changes get a copy
    const translated = new Map<string, ReturnType<typeof translateUnit>>()
    const refs = new Map<string, string[]>()
    const queue = texts.flatMap((t) => classUnitRefs(t, base))
    while (queue.length > 0) {
      const path = queue.shift()!
      if (refs.has(path)) continue
      if (refs.size > MAX_UNITS) throw new Error(`more than ${MAX_UNITS} ${base} units to look at`)
      const text = src.read(path)
      if (text === null) {
        refs.set(path, [])
        notes.push(`${path}: named by a skill, not in Hammerwatch 2`)
        continue
      }
      const r = translateUnit(text, { weapons, stats })
      translated.set(path, r)
      const next = classUnitRefs(text, base)
      refs.set(path, next)
      queue.push(...next)
    }
    // a unit needs its own copy when it changed, or names one that has one
    const copied = new Set([...translated].filter(([, r]) => r.changed).map(([p]) => p))
    for (let grew = true; grew; ) {
      grew = false
      for (const [p, next] of refs) {
        if (!copied.has(p) && next.some((n) => copied.has(n))) {
          copied.add(p)
          grew = true
        }
      }
    }
    const renames = new Map([...copied].map((p) => [p, unitCopyPath(p, tag)]))
    for (const p of copied) {
      overlay.set(renames.get(p)!, renamePaths(translated.get(p)!.text, renames))
      for (const n of translated.get(p)!.notes) notes.push(`${p}: ${n}`)
    }

    const skillPaths: string[] = []
    stems.forEach((stem, i) => {
      // the binds this skill's units deal weapon damage through
      const unitBinds = new Map<string, BindScale>()
      const seen = new Set<string>()
      const stack = classUnitRefs(texts[i], base)
      while (stack.length > 0) {
        const p = stack.pop()!
        if (seen.has(p)) continue
        seen.add(p)
        for (const [b, h] of translated.get(p)?.binds ?? []) unitBinds.set(b, h)
        stack.push(...(refs.get(p) ?? []))
      }
      // the passives sell in the defence column; an extra skill after them is owned
      const column: ShopColumn = i >= 4 && i < 6 ? 'def' : 'off'
      const r = translateSkill(texts[i], {
        lang: src.lang,
        weapons,
        owned: i <= 1 || i >= 6 || (v.owned ?? []).includes(stem),
        // the dash, owned by every build, carries what the starting weapons gave besides damage
        ...(i === 1 && startItemMods.length > 0 ? { extraModifiers: startItemMods } : {}),
        column,
        drop: new Set(v.drop ?? []),
        ...(HW2_SKILL_TWEAKS[stem] === undefined ? {} : { tweak: HW2_SKILL_TWEAKS[stem] }),
        stats,
        unitBinds
      })
      const path = variantSkillPath(v, stem)
      // its summons, with the numbers they'd read from it written in (summons.ts)
      const summons = bakeSummons(renamePaths(r.text, renames), {
        base,
        variant: v.id,
        read: (p) => overlay.get(p) ?? src.read(p),
        finish: (t) => translateUnit(t, { weapons, stats }).text
      })
      overlay.set(path, summons.text)
      for (const [p, t] of summons.files) overlay.set(p, t)
      for (const n of [...r.notes, ...summons.notes]) notes.push(`${hw2VariantClassId(v)} ${stem}: ${n}`)
      skillPaths.push(HW2_PREFIX + path)
    })
    // AE skills the class's builds own (the paladin's block), then the twin's misc
    // skills (health, mana, armor): each build its own copy, so their ladders are
    // its own; AE's shared speed and combo stay shared
    const extras = [...(HW2_AE_SKILLS[base] ?? []), ...aeExtras].map((path) => {
      if (path.startsWith('players/shared/')) return path
      const text = src.aeRead(path)
      if (text === null) {
        notes.push(`${hw2VariantClassId(v)}: AE has no ${path} to copy; the build shares AE's`)
        return path
      }
      const stem = path.slice(path.lastIndexOf('/') + 1, -'.sval'.length)
      const copy = `${HW2_PREFIX}players/${base}/skills/${v.id}/${stem}_${v.id}.sval`
      ownFiles.push({ path: copy, text })
      return copy
    })
    classDicts.push(classDict(v, [...skillPaths, ...extras], body, twin))
  }

  // the class's buffs, less what AE doesn't support (Inner Flame's fire resistance)
  const buffsPath = `tweak/buffs/buffs_${base}.sval`
  const buffs = src.read(buffsPath)
  const strippedBuffs = buffs === null ? null : translateBuffs(buffs)
  if (strippedBuffs !== null) overlay.set(buffsPath, strippedBuffs)

  const files: Array<{ path: string; text: string }> = [
    {
      path: `players/classes_hw2_${base}.sval`,
      text: `<loader order="1">PlayerClass::LoadMultiple</loader>\n${writeSvalNode({ tag: 'array', text: '', children: classDicts })}`
    }
  ]
  files.push(...ownFiles)
  // the twin's colours, for each variant
  const colors = loaderList(src.aeColors)
  const ours: SvalNode[] = []
  for (const v of variants) {
    for (const d of colors.children) {
      const plr = d.children.find((c) => c.name === 'plr-class')?.text.trim()
      const id = d.children.find((c) => c.name === 'id')?.text.trim() ?? ''
      if (plr !== cls.aeTwin) continue
      const copy: SvalNode = {
        ...d,
        children: d.children.map((c) =>
          c.name === 'id'
            ? { ...c, text: `${hw2VariantClassId(v)}${id.slice(cls.aeTwin.length)}` }
            : c.name === 'plr-class'
              ? { ...c, text: hw2VariantClassId(v) }
              : c
        )
      }
      ours.push(copy)
    }
  }
  if (ours.length === 0) notes.push(`AE's colours have none for ${cls.aeTwin}`)
  files.push({
    path: `players/colors_hw2_${base}.sval`,
    text: `<loader order="1">PlayerColor::LoadMultiple</loader>\n${writeSvalNode({ tag: 'array', text: '', children: ours })}`
  })

  const roots = [`${HW2_PREFIX}players/${base}/${base}.unit`, ...[...overlay.keys()].filter((p) => p.endsWith('.sval')).map((p) => HW2_PREFIX + p)].sort()
  return { modId: hw2ClassModId(base), overlay, roots, files, notes }
}
