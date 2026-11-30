import { STOCK_DATA, chainLevels, prunePlayerTweaks } from './fields'
import type { PlayerData, PlayerFieldDef, PlayerTweaks } from './fields'

/**
 * The Players tab's quick setup: whole-game knobs that write ordinary
 * per-value overrides, so everything they do shows (and stays editable) in
 * the per-skill editor below. Each knob is measured from stock, never from
 * the current value, so setting ×2 twice is still ×2. Pure.
 */

export type StatGroupId = 'cost' | 'damage' | 'health' | 'mana' | 'armor'

export interface StatGroup {
  id: StatGroupId
  label: string
  /** shown as the knob's tooltip */
  description: string
  matches(field: PlayerFieldDef): boolean
}

const isDamage = (name: string): boolean => /(^|-)(dmg|damage)(-|$)/.test(name) && name !== 'dmg-per-mana'

/** Only the all-classes fields: a class's own copy follows them unless edited. */
const unscoped = (f: PlayerFieldDef): boolean => f.kind === 'stat' || f.classId === undefined

export const STAT_GROUPS: readonly StatGroup[] = [
  {
    id: 'cost',
    label: 'Prices',
    description: 'Every price in the shops: skills, upgrades, potions and items.',
    matches: (f) => f.kind === 'cost' && unscoped(f)
  },
  {
    id: 'damage',
    label: 'Damage',
    description: 'Every damage bind: attacks, projectiles, bombs, fields, clouds, damage multipliers.',
    matches: (f) => f.kind === 'bind' && unscoped(f) && (isDamage(f.name) || f.name.endsWith('dmg-multiplier'))
  },
  {
    id: 'health',
    label: 'Health',
    description: 'Base health, the health upgrades, healing and health regen.',
    matches: (f) =>
      unscoped(f) &&
      (f.name === 'base-health' ||
        f.name === 'base-health-regen' ||
        f.name === 'player-max-health-set' ||
        f.name === 'player-health-regen-set' ||
        f.name === 'heal' ||
        f.name === 'beam-heal')
  },
  {
    id: 'mana',
    label: 'Mana',
    description: 'Base mana, mana regen and the mana upgrades.',
    matches: (f) =>
      unscoped(f) &&
      (f.name === 'base-mana' ||
        f.name === 'base-mana-regen' ||
        f.name === 'player-max-mana-set' ||
        f.name === 'player-mana-regen-set' ||
        f.name === 'mana-amount')
  },
  {
    id: 'armor',
    label: 'Armor',
    description: 'Every armor value, from the start and from the armor upgrades.',
    matches: (f) => unscoped(f) && f.name === 'player-armor-set'
  }
]

export function statGroup(id: StatGroupId): StatGroup {
  return STAT_GROUPS.find((g) => g.id === id)!
}

export function fieldsOfGroup(id: StatGroupId, data: PlayerData = STOCK_DATA): PlayerFieldDef[] {
  const group = statGroup(id)
  return data.fields.filter((f) => group.matches(f))
}

/** stock × factor, rounded the way the field is stored. */
export function scaled(field: PlayerFieldDef, factor: number): number {
  const v = field.stock * factor
  return field.type === 'int' ? Math.round(v) : Math.round(v * 1000) / 1000
}

function setField(out: PlayerTweaks, field: PlayerFieldDef, value: number): void {
  if (value === field.stock) delete out[field.key]
  else out[field.key] = value
}

/** Every field of the group at stock × `factor`; other overrides are kept. */
export function applyGroupFactor(id: StatGroupId, factor: number, tweaks: PlayerTweaks, data: PlayerData = STOCK_DATA): PlayerTweaks {
  const out = { ...tweaks }
  if (!Number.isFinite(factor) || factor < 0) return out
  for (const f of fieldsOfGroup(id, data)) setField(out, f, scaled(f, factor))
  return out
}

/**
 * The factor the group is at, read back from the overrides: 1 when untouched,
 * the common factor when every non-zero field is stock × it, else null (the
 * values were edited by hand).
 */
export function deriveGroupFactor(id: StatGroupId, tweaks: PlayerTweaks, data: PlayerData = STOCK_DATA): number | null {
  const fields = fieldsOfGroup(id, data).filter((f) => f.stock !== 0)
  let factor: number | undefined
  for (const f of fields) {
    const v = tweaks[f.key]
    if (v === undefined) continue
    factor = v / f.stock
    break
  }
  if (factor === undefined) return 1
  const f0 = Math.round(factor * 1000) / 1000
  for (const f of fields) {
    const v = tweaks[f.key] ?? f.stock
    if (v !== scaled(f, f0)) return null
  }
  return f0
}

/**
 * Every class starts with every skill it can own and every modifier of it,
 * each at the top of its ladder (AE's `starting-level`), tiers added past
 * stock included, so the game reads the real top-tier binds — nova
 * projectiles and combo buffs included — and the skill shop has nothing left
 * to sell. Tiers added after this stay for sale (the shop script is patched
 * to list them, `SHOP_OWNED_LEVEL_FIXES`). Every stock skill price is 0 too.
 */
export function applyFullyUpgraded(tweaks: PlayerTweaks, data: PlayerData = STOCK_DATA): PlayerTweaks {
  const out = { ...tweaks }
  for (const f of data.fields) {
    if (f.kind === 'unlock') setField(out, f, chainLevels(f.chainKey!, tweaks, data))
    else if (f.kind === 'cost' && f.chainKey !== undefined && f.classId === undefined) setField(out, f, 0)
  }
  return prunePlayerTweaks(out, data)
}

/** Every price at 0, nothing else touched. */
export function applyEverythingFree(tweaks: PlayerTweaks, data: PlayerData = STOCK_DATA): PlayerTweaks {
  return applyGroupFactor('cost', 0, tweaks, data)
}
