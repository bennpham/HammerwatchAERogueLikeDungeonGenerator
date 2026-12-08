import type { PlayerChain, PlayerClass, PlayerSkillFile, PlayerStock } from './model'

/**
 * Workshop class mods (docs/discovery/class-mods.md) in the Players tab. A
 * class mod adds its classes through its own `players/classes_<x>.sval` and
 * ships their skill files; the main process reads one (a workshop `.bin` or an
 * unpacked folder) into a {@link ClassModSnapshot} with the same parsers as
 * AE's own snapshot, and `buildPlayerData` folds the loaded ones in. Pure.
 *
 * Everything a mod brings is named under its id, `<modId>~`, inside the keys
 * AE's own use, so no two mods ever share a key (Sam and Dragonslayer both
 * ship a `dra_misc_armor.sval`) and a key of a mod that isn't loaded is still
 * known as one:
 *
 *   player.class.sam~sam.base-health                 a class stat (classes_sam.sval)
 *   player.sam~sam_smg.2.cost                        a skill file of the mod
 *   player.sam~sam@shared_speed_melee.1.movespeed-mul  the class's own copy of a stock shared file
 */

export type ClassModOrigin = 'workshop' | 'folder' | 'hw2'

export interface ClassModSnapshot {
  /** the `.bin` or folder name, as {@link classModId} cleans it: `class-dragonslayer`, `sam` */
  id: string
  /** the mod's `info.xml` name, for the dialog */
  label: string
  /** a workshop pack, an unpacked folder, or built from Hammerwatch 2's classes (custom/hw2/classes) */
  origin: ClassModOrigin
  /** its classes, under their own ids, each with the `classes_<x>.sval` it is in */
  classes: PlayerClass[]
  /** the skill files the mod ships itself, under their own names */
  skills: PlayerSkillFile[]
  /** what a scenario carries of the mod, with a content hash each */
  files: Array<{ path: string; hash: string }>
  /** the carried files that replace one of AE's own (Sam's `PlayerSkill.as`) */
  replaces: string[]
}

/**
 * A short fingerprint of what a mod carries (FNV-1a over its paths and
 * hashes), so an install can tell the mod changed since generation.
 */
export function classModVersion(mod: ClassModSnapshot): string {
  let h = 0x811c9dc5
  for (const f of mod.files) {
    for (const ch of `${f.path}:${f.hash}\n`) {
      h ^= ch.charCodeAt(0)
      h = Math.imul(h, 0x01000193) >>> 0
    }
  }
  return h.toString(16).padStart(8, '0')
}

export const MOD_SEP = '~'

const MOD_ID = /^[a-z][a-z0-9_-]*$/

/** A `.bin` or folder name as a mod id: lowercase, anything else `_`, starting with a letter. */
export function classModId(name: string): string {
  const id = name.toLowerCase().replace(/\.bin$/, '').replace(/[^a-z0-9_-]/g, '_')
  return MOD_ID.test(id) ? id : `m${id}`
}

export function isClassModId(id: string): boolean {
  return MOD_ID.test(id)
}

/** `sam` + `sam_smg` → `sam~sam_smg`. */
export function modScoped(modId: string, id: string): string {
  return `${modId}${MOD_SEP}${id}`
}

/** The mod a scoped id (`sam~sam`) belongs to; undefined for AE's own. */
export function modOfId(id: string): string | undefined {
  const at = id.indexOf(MOD_SEP)
  return at < 0 ? undefined : id.slice(0, at)
}

/** The id as the game knows it: `sam~sam` → `sam`. */
export function realId(id: string): string {
  return id.slice(id.indexOf(MOD_SEP) + 1)
}

const MOD_KEY = /^player\.(?:class\.)?([a-z][a-z0-9_-]*)~/

/** The class mod a `player.*` key belongs to, or undefined for AE's own keys. */
export function modIdOfKey(key: string): string | undefined {
  return MOD_KEY.exec(key)?.[1]
}

function scopedChain(modId: string, chain: PlayerChain): PlayerChain {
  return { ...chain, key: modScoped(modId, chain.key) }
}

/**
 * AE's snapshot with the mods' classes and skill files added, every id and
 * chain key under its mod. Paths stay as the game knows them. A mod class
 * keeps its own classes file; its skill list still names stock files it uses
 * (the shared speed and combo), which then count it among their classes.
 */
export function withClassMods(stock: PlayerStock, mods: readonly ClassModSnapshot[]): PlayerStock {
  if (mods.length === 0) return stock
  const classes = [...stock.classes]
  const skills = [...stock.skills]
  for (const mod of mods) {
    for (const c of mod.classes) classes.push({ ...c, id: modScoped(mod.id, c.id), modId: mod.id })
    for (const f of mod.skills) {
      skills.push({ ...f, stem: modScoped(mod.id, f.stem), chains: f.chains.map((c) => scopedChain(mod.id, c)) })
    }
  }
  return { ...stock, classes, skills }
}
