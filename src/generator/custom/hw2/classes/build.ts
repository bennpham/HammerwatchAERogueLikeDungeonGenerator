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
import { skillShop } from './shop'
import { expandSvalMacros } from './macros'
import { classBuffsFile, poisonAmountsIn, poisonEntries, poisonMacros, withEntries } from './poison'
import { bakeSummons } from './summons'
import { HW2_BALANCE, isKeep, skillBalance } from './table'
import { FLUX_STACKS, LOCKED_FLUX_STACKS, isFluxElement, lockElementalFlux, lockedFluxStacks } from './flux'
import type { FluxElement } from './flux'
import {
  CRUSADER_STACKS,
  FROST_BARRIER_STACKS,
  HW2_PALADIN_STACKS,
  HW2_WIZARD_STACKS,
  ROGUE_BUFFS,
  SMOKE_CLOUD_INC,
  crusaderStacks,
  frostBarrierStacks,
  redesignBarrier,
  redesignCrusader,
  redesignPoisoner,
  redesignSneakAttack,
  literalCounter,
  redesignMortalStrike,
  redesignWolf,
  RANGER_BUFFS,
  WOLF_INC,
  BOMB_EXPLODE_INC,
  dashBombInc,
  withRangerBuffs,
  wolfInc,
  redesignShadowStep,
  redesignSmokeCloud,
  stunningSmokeCloud,
  withRogueBuffs
} from './redesign'
import { HW2_BUILD_BLURBS, HW2_BUILD_DESCS, HW2_SKILL_BLURBS } from './text'
import { translateShared, translateSkill, translateUnit } from './translate'
import type { ShownLine } from './numbers'
import type { Elements, Hand, Hw2Lang, ShopColumn, UnitContext } from './translate'
import { HW2_AE_SKILLS, HW2_CLASS_BASES, HW2_DEAD_TALENTS, HW2_SKILL_TWEAKS, hw2ClassModId, hw2VariantClassId, hw2VariantsOf } from './variants'
import type { Hw2ClassId, Hw2Variant } from './variants'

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
  /** each sold skill's and talent's shop number lines by level (numbers.ts), by `<build> <id>` */
  numbers: Map<string, ShownLine[][]>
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

/** The class's weapon elements, the main hand turned to the build's element (the wizard's bolts). */
export function elementsOf(v: Hw2Variant): Elements {
  const base = HW2_CLASS_BASES[v.base]
  return { main: v.element === undefined ? base.weapon.main : [{ element: v.element, share: 1 }], off: base.weapon.off }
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

/**
 * AE's aiming (`scripts/Behaviors/Actors/Player/PlayerTargetingHelper.as`)
 * draws a skill's target with effects at a dev path neither game ships
 * (`temp/myran/`). With none there, it throws on every frame and the player
 * stays stuck aiming: no cast, no turning, no attack (Pillars of Justice,
 * played 2026-12-08). No AE skill aims at a spot or charges, so AE never hit
 * this. HW2's position skills do (Meteor, Lay on Hands, Entangle, Pillars).
 * Each class mod ships HW2's own pair (`effects/player/`, whose script draws
 * them) at AE's path, with their sheet carried under `hw2/`.
 */
export const AE_TARGET_EFFECTS: ReadonlyArray<readonly [ae: string, hw2: string]> = [
  ['temp/myran/target_aoe.effect', 'effects/player/target_aoe.effect'],
  ['temp/myran/target_dir.effect', 'effects/player/target_dir.effect']
]

/**
 * Stacks HW2 spends a moment after a spell's `castspell` trigger: Phase Shift's
 * Mana Surge discount goes 100 ms after it (`phase_shift_spell_cd`). AE fires
 * that trigger on the click but takes the mana at the cast point (330 ms in for
 * Meteor), so the discount was gone when the cost was paid, and the cast failed
 * short of mana (the user, 2026-12-08: "my 47 mana meteor goes back to 63 mana
 * and gets cancelled"). The timer is held past the class's longest cast point.
 */
/** A note's mark: a talent level whose numbers can't reach a summon its skill's ranks set (summons.ts `lost`). */
export const LOST_UNDER_RANKS = 'talent numbers lost under the ranks:'

export const SPENT_AFTER_CAST: Readonly<Partial<Record<Hw2ClassId, ReadonlyArray<{ file: string; id: string }>>>> = {
  wizard: [{ file: 'tweak/buffs/stacks_wizard.sval', id: 'phase_shift_spell_cd' }]
}

/** A stack's timer (its first `time` after its id) at least `ms`; null when there's none. */
export function holdPastCast(text: string, id: string, ms: number): string | null {
  const at = text.indexOf(`<string name="id">${id}</string>`)
  if (at < 0) return null
  const next = text.indexOf('<string name="id">', at + 1)
  const end = next < 0 ? text.length : next
  const time = /<int name="time">\s*(\d+)\s*<\/int>/.exec(text.slice(at, end))
  if (time === null) return null
  const from = at + time.index
  const held = `<int name="time">${Math.max(Number(time[1]), ms)}</int>`
  return text.slice(0, from) + held + text.slice(from + time[0].length)
}

/** HW2's `players/<class>/…` unit and include paths a text names. */
function classUnitRefs(text: string, base: Hw2ClassId): string[] {
  const re = new RegExp(`players/${base}/[\\w/.-]+?\\.(?:unit|inc)\\b`, 'g')
  return [...new Set([...text.matchAll(re)].map((m) => m[0]))].sort()
}

/**
 * The numbers translated skills set at their first level, for a summon that reads
 * another skill's (summons.ts `others`): the first skill to set one wins.
 */
function otherBinds(texts: readonly string[]): Map<string, SvalNode> {
  const out = new Map<string, SvalNode>()
  for (const t of texts) {
    const binds = parseSval(expandSvalMacros(t)).children.find((c) => c.name === 'skill')?.children.find((c) => c.name === 'binds')
    for (const b of binds?.children ?? []) if (b.name !== undefined && /^(int|float)$/.test(b.tag) && !out.has(b.name)) out.set(b.name, b)
  }
  return out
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

/** The body keys of a class dict, which each build takes from its AE twin (the table's rule 8). */
const BODY: ReadonlyArray<[tag: string, key: string, fallback: string]> = [
  ['int', 'base-health', '50'],
  ['int', 'base-mana', '50'],
  ['int', 'base-stamina', '1'],
  ['int', 'level-health', '0'],
  ['int', 'level-mana', '0'],
  ['int', 'level-stamina', '0'],
  ['float', 'base-health-regen', '0'],
  ['float', 'base-mana-regen', '1'],
  ['float', 'base-stamina-regen', '0'],
  ['float', 'level-health-regen', '0'],
  ['float', 'level-mana-regen', '0'],
  ['float', 'level-stamina-regen', '0']
]

/** One AE class dict for a variant: its AE twin's body (health, mana, regen) and icon, and its line on the selection screen. */
function classDict(v: Hw2Variant, skills: string[], twin: SvalNode | undefined): SvalNode {
  const s = (tag: string, name: string, text: string): SvalNode => ({ tag, name, text, children: [] })
  const base = HW2_CLASS_BASES[v.base]
  const kids: SvalNode[] = [s('string', 'id', hw2VariantClassId(v)), s('string', 'unit', `${HW2_PREFIX}players/${v.base}/${v.base}.unit`)]
  const icon = twin?.children.find((c) => c.name === 'icon')
  if (icon !== undefined) kids.push(icon)
  kids.push({ tag: 'array', name: 'skills', text: '', children: skills.map((p) => ({ tag: 'string', text: p, children: [] })) })
  for (const k of ['base-str', 'base-dex', 'base-int', 'level-str', 'level-dex', 'level-int']) kids.push(s('int', k, '0'))
  for (const [tag, key, fallback] of BODY) kids.push(s(tag, key, twin?.children.find((c) => c.name === key)?.text.trim() ?? fallback))
  kids.push(s('string', 'name', `HW2 ${base.label} - ${v.label}`))
  kids.push(s('string', 'desc', HW2_BUILD_DESCS[hw2VariantClassId(v)] ?? `Hammerwatch 2 ${base.label.toLowerCase()}, ${v.label} build.`))
  return { tag: 'dict', text: '', children: kids }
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
  const numbers = new Map<string, ShownLine[][]>()
  const overlay = new Map<string, string>()
  const read = (path: string): string => {
    const t = src.read(path)
    if (t === null) throw new Error(`Hammerwatch 2 has no ${path}`)
    return t
  }
  const twin = aeClassDict(src.aeClasses, cls.aeTwin)
  if (twin === undefined) notes.push(`AE has no ${cls.aeTwin} class to take misc skills, icon and colours from`)
  const twinSkills = (twin?.children.find((c) => c.name === 'skills')?.children ?? []).map((c) => c.text.trim())
  // AE's classes list six class skills, then the misc and shared ones
  const aeExtras = twinSkills.slice(6)
  const startItemMods = startingItemModifiers(src.read('tweak/items/equipment/equipment_start.inc'), base)
  // the twin table's constants, and those written somewhere (each must be)
  const { constants } = HW2_BALANCE[base]
  const applied = new Set<string>()

  const classDicts: SvalNode[] = []
  /** the longest cast point of any of the class's skills in these builds, in ms */
  let longestCastpoint = 0
  /** files shipped as they are: each build's copies of AE's misc skills */
  const ownFiles: Array<{ path: string; text: string }> = []
  /** the elements builds hold Elemental Flux to */
  const lockedFlux = new Set<FluxElement>()
  /** the Crusader's damage vector by level, when a build has it (redesign.ts) */
  let crusaderDmg: string[] | undefined
  /** whether a build has the ice tank's Barrier (redesign.ts) */
  let frostBarrier = false
  /** the class's buffs file, which holds a poison buff for each amount the builds name (poison.ts) */
  const poisonFile = classBuffsFile(base)
  for (const v of variants) {
    if (v.base !== base) throw new Error(`variant ${v.id} is a ${v.base}, not a ${base}`)
    const elements = elementsOf(v)
    const unitCtx: UnitContext = { elements, constants, applied, poisonFile }
    const tag = elements.main.map((w) => w.element).join('_') || 'none'
    const stems = [v.attack, ...v.actives, ...v.passives, ...(v.extra ?? [])]
    const texts = stems.map((stem) => {
      const text = read(`players/${base}/skills/${stem}.sval`)
      if (stem === 'rog_smoke_cloud') return redesignSmokeCloud(text)
      if (stem === 'rog_poisoner') return redesignPoisoner(text)
      if (stem === 'rog_sneak_attack') return redesignSneakAttack(text)
      if (stem === 'rog_mortal_strike') return redesignMortalStrike(text)
      if (stem === 'ran_summon_wolf') return redesignWolf(text)
      if (stem === 'wiz_barrier') {
        frostBarrier = true
        return redesignBarrier(text)
      }
      if (stem === 'rog_shadow_step') return redesignShadowStep(text)
      if (stem === 'pal_crusader') {
        const r = redesignCrusader(text)
        crusaderDmg = r.dmgMul
        return r.text
      }
      if (stem !== 'wiz_master_elementalist' || v.lockFlux !== true) return text
      if (!isFluxElement(v.element)) throw new Error(`${hw2VariantClassId(v)} locks Elemental Flux but has no fire, ice or lightning element`)
      lockedFlux.add(v.element)
      return lockElementalFlux(text, v.element)
    })
    for (const t of texts) for (const m of t.matchAll(/<int name="castpoint">\s*(\d+)\s*<\/int>/g)) longestCastpoint = Math.max(longestCastpoint, Number(m[1]))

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
      // the Smoke Screen's cloud stuns (redesign.ts)
      const stunning = path === SMOKE_CLOUD_INC ? stunningSmokeCloud(text) : null
      if (path === SMOKE_CLOUD_INC && stunning === null) throw new Error(`${path}: no smoke_cloud_area buff to stun beside`)
      // the wolf marks its bites and shares Protective Bond without binds (redesign.ts)
      const wolf = path === WOLF_INC ? wolfInc(text) : null
      if (path === WOLF_INC && wolf === null) throw new Error(`${path}: no protection-buff aura or coordinated-buff mark`)
      // the dash's bomb deals its own damage, with or without Grenade owned (redesign.ts)
      const bomb = path === BOMB_EXPLODE_INC ? dashBombInc(text) : null
      if (path === BOMB_EXPLODE_INC && bomb === null) throw new Error(`${path}: no %if !DASH branch`)
      const r = translateUnit(path, stunning ?? wolf ?? bomb ?? text, unitCtx)
      if (stunning !== null || wolf !== null || bomb !== null) r.changed = true
      translated.set(path, r)
      const next = classUnitRefs(text, base)
      refs.set(path, next)
      queue.push(...next)
    }
    // a unit that sets an include's poison macro sets its buff too (poison.ts)
    const macros = new Set([...translated.values()].flatMap((r) => [...r.poisons.macros]))
    for (const r of translated.values()) {
      const text = poisonMacros(r.text, macros, poisonFile, r.poisons)
      if (text !== r.text) r.changed = true
      r.text = text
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
    // every skill translated first: a summon may read another skill's numbers (summons.ts `others`)
    const results = stems.map((stem, i) => {
      // the binds this skill's units deal weapon damage through
      const unitWeaponBinds = new Map<string, Hand>()
      const unitPoisonBinds = new Set<string>()
      const seen = new Set<string>()
      const stack = classUnitRefs(texts[i], base)
      while (stack.length > 0) {
        const p = stack.pop()!
        if (seen.has(p)) continue
        seen.add(p)
        for (const [b, h] of translated.get(p)?.weaponBinds ?? []) unitWeaponBinds.set(b, h)
        for (const b of translated.get(p)?.poisons.binds ?? []) unitPoisonBinds.add(b)
        stack.push(...(refs.get(p) ?? []))
      }
      // the passives sell in the defence column unless the shop row says otherwise; an extra skill after them is owned
      const column: ShopColumn = i >= 4 && i < 6 ? 'def' : 'off'
      const shop = skillShop(base, stem, v.id)
      // AE's selection screen shows the first six skills' hover text
      const blurb = i < 6 ? (HW2_BUILD_BLURBS[hw2VariantClassId(v)]?.[stem] ?? HW2_SKILL_BLURBS[base][stem]) : undefined
      return translateSkill(texts[i], {
        lang: src.lang,
        stem,
        elements,
        ...(skillBalance(base, stem, v.id) === undefined ? {} : { row: skillBalance(base, stem, v.id)! }),
        constants,
        applied,
        owned: i <= 1 || i >= 6 || (v.owned ?? []).includes(stem),
        // the dash, owned by every build, carries what the starting weapons gave besides damage
        ...(i === 1 && startItemMods.length > 0 ? { extraModifiers: startItemMods } : {}),
        column,
        ...(shop === undefined ? {} : { shop }),
        ...(blurb === undefined ? {} : { blurb }),
        // the build's own drops, and the talents AE gives nothing for
        drop: new Set([...(v.drop ?? []), ...Object.keys(HW2_DEAD_TALENTS)]),
        ...(HW2_SKILL_TWEAKS[stem] === undefined ? {} : { tweak: HW2_SKILL_TWEAKS[stem] }),
        unitWeaponBinds,
        unitPoisonBinds,
        poisonFile
      })
    })
    stems.forEach((stem, i) => {
      const r = results[i]
      const path = variantSkillPath(v, stem)
      // its summons, with the numbers they'd read from it written in (summons.ts)
      const summons = bakeSummons(renamePaths(r.text, renames), {
        base,
        variant: v.id,
        read: (p) => overlay.get(p) ?? src.read(p),
        finish: (t) => translateUnit('', t, unitCtx).text,
        // the Smoke Screen's cloud read its poison as nothing (summons.ts)
        ...(stem === 'rog_smoke_cloud' ? { areas: true } : {}),
        others: otherBinds(results.filter((_, k) => k !== i).map((x) => x.text))
      })
      overlay.set(path, stem === 'rog_evasion' ? literalCounter(summons.text) : summons.text)
      for (const [p, t] of summons.files) overlay.set(p, t)
      for (const [id, lines] of r.numbers) numbers.set(`${hw2VariantClassId(v)} ${id}`, lines)
      for (const n of [...r.notes, ...summons.notes]) notes.push(`${hw2VariantClassId(v)} ${stem}: ${n}`)
      for (const l of summons.lost) notes.push(`${hw2VariantClassId(v)} ${stem}: ${LOST_UNDER_RANKS} ${l}`)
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
    classDicts.push(classDict(v, [...skillPaths, ...extras], twin))
  }

  // the class's buffs and floating actions: less what AE doesn't support (Inner
  // Flame's fire resistance), with the table's numbers (Battle Banner's buff)
  const shared: UnitContext = { elements: { main: cls.weapon.main, off: cls.weapon.off }, constants, applied, poisonFile }
  for (const path of [`tweak/buffs/buffs_${base}.sval`, `players/${base}/skills/actions.sval`]) {
    const hw2 = src.read(path)
    // the Smoke Screen's stun, Shadow Step's escape and Shadow Recuperation's regen (redesign.ts)
    let text = hw2 !== null && path === ROGUE_BUFFS ? withRogueBuffs(hw2) : hw2 !== null && path === RANGER_BUFFS ? withRangerBuffs(hw2) : hw2
    // the poison buffs the builds apply (poison.ts)
    // (named by the files written so far: the summon copies get theirs as they're baked)
    const amounts = path === poisonFile ? poisonAmountsIn(overlay.values(), poisonFile) : new Set<number>()
    if (amounts.size > 0) {
      if (text === null) throw new Error(`Hammerwatch 2 has no ${poisonFile} for the ${base}'s poison buffs`)
      text = withEntries(text, poisonEntries(amounts), poisonFile)
    }
    const out = text === null ? null : translateShared(path, text, shared)
    if (out !== null) overlay.set(path, out)
    else if (text !== null && text !== hw2) overlay.set(path, text)
  }
  // stacks spent a moment after a cast, held until the mana is taken (SPENT_AFTER_CAST)
  for (const { file, id } of SPENT_AFTER_CAST[base] ?? []) {
    const text = src.read(file)
    const held = text === null ? null : holdPastCast(text, id, longestCastpoint + 100)
    if (held === null) notes.push(`${file}: no ${id} timer to hold past the cast point`)
    else overlay.set(file, held)
  }
  // the element stacks a locked Flux holds (flux.ts)
  if (lockedFlux.size > 0) overlay.set(LOCKED_FLUX_STACKS, lockedFluxStacks(read(FLUX_STACKS), [...lockedFlux].sort()))
  // the Crusader's stack, a copy per level with its damage (redesign.ts)
  if (crusaderDmg !== undefined) overlay.set(CRUSADER_STACKS, crusaderStacks(read(HW2_PALADIN_STACKS), crusaderDmg))
  if (frostBarrier) overlay.set(FROST_BARRIER_STACKS, frostBarrierStacks(read(HW2_WIZARD_STACKS)))
  // a kept number in a file no class rewrites (HW2's shared status effects) has nothing to do
  for (const [id, value] of Object.entries(constants)) {
    if (!applied.has(id) && !isKeep(value)) notes.push(`the twin table's constant ${id} matched no number in the class's files`)
  }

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

  // the aim AE draws for HW2's position and charged skills (AE_TARGET_EFFECTS)
  const aimRoots: string[] = []
  for (const [aePath, hw2Path] of AE_TARGET_EFFECTS) {
    const text = src.read(hw2Path)
    if (text === null) {
      notes.push(`Hammerwatch 2 has no ${hw2Path}: AE's aiming at a spot would stick`)
      continue
    }
    const dir = hw2Path.slice(0, hw2Path.lastIndexOf('/') + 1)
    files.push({ path: aePath, text: text.replace(/(["'])\.\//g, `$1${HW2_PREFIX}${dir}`) })
    aimRoots.push(HW2_PREFIX + hw2Path)
  }

  const roots = [`${HW2_PREFIX}players/${base}/${base}.unit`, ...aimRoots, ...[...overlay.keys()].filter((p) => p.endsWith('.sval')).map((p) => HW2_PREFIX + p)].sort()
  return { modId: hw2ClassModId(base), overlay, roots, files, notes, numbers }
}

/** One build as Load custom describes it: its selection-screen line and its first six skills' hover text. */
export interface Hw2BuildGuide {
  /** the class id (`hw2_wizard_storm`) */
  id: string
  name: string
  desc: string
  skills: Array<{ name: string; blurb: string }>
}

/** The builds of a built class mod, in its class file's order, as Load custom's builds dialog shows them. */
export function hw2BuildGuides(build: Hw2ClassModBuild): Hw2BuildGuide[] {
  const file = build.files.find((f) => /^players\/classes_hw2_[a-z]+\.sval$/.test(f.path))
  if (file === undefined) return []
  const field = (n: SvalNode | undefined, key: string): string => n?.children.find((c) => c.name === key)?.text.trim() ?? ''
  return loaderList(file.text)
    .children.filter((d) => d.tag === 'dict')
    .map((d) => {
      const paths = (d.children.find((c) => c.name === 'skills')?.children ?? []).map((s) => s.text.trim()).slice(0, 6)
      const skills = paths.flatMap((p) => {
        const text = build.overlay.get(p.startsWith(HW2_PREFIX) ? p.slice(HW2_PREFIX.length) : p)
        if (text === undefined) return []
        const root = parseSval(text)
        const name = field(root, 'alt-name') || field(root, 'name')
        return name === '' ? [] : [{ name, blurb: field(root, 'alt-description') }]
      })
      return { id: field(d, 'id'), name: field(d, 'name'), desc: field(d, 'desc'), skills }
    })
}
