import { STOCK_DATA, holdKey, levelsKey, unlockKey } from './fields'
import type { PlayerData, PlayerTweaks } from './fields'
import type { PlayerChain } from './model'
import { addedFieldSpecs, canAddTiers } from './ladder'

/**
 * What the Hammerwatch 2 player presets do to AE's shop (asked 2026-11-28):
 * each class owns its skills 2 and 3 from the start, and the upgrades that
 * make a character tougher or hit harder sell up to {@link HW2_SHOP_TIERS}
 * tiers, while what would break the game stays where stock leaves it.
 * Pure data over the stock snapshot; no Hammerwatch 2 files are read.
 */

/** How many tiers an HW2 preset's growing upgrades sell. */
export const HW2_SHOP_TIERS = 99

/**
 * Each class's skills 2 and 3 (counting from 0, in AE's `players/classes.sval`
 * order): the two active skills a class otherwise buys. Their upgrades, and the
 * class's passives, stay for sale.
 */
export const HW2_OWNED_SKILLS: Readonly<Record<string, readonly [string, string]>> = {
  wizard: ['wiz_fire_nova', 'wiz_meteor'],
  paladin: ['pal_healing', 'pal_whirlwind'],
  ranger: ['ran_growth', 'ran_flurry'],
  thief: ['thief_smoke', 'thief_chain'],
  sorcerer: ['sorc_nova', 'sorc_ice_orb'],
  priest: ['priest_draining_field', 'priest_cripple_aura'],
  warlock: ['warlock_gargoyle', 'warlock_storm']
}

/**
 * The numbers an added tier may raise: health, mana, armor, their regen,
 * damage and healing amounts, the combo timer and the combo regen buffs.
 */
export const GROWING_NUMBERS: ReadonlySet<string> = new Set([
  // the character
  'player-max-health-set',
  'player-max-mana-set',
  'player-armor-set',
  'player-mana-regen-set',
  'player-health-regen-set',
  // damage and healing
  'proj-damage',
  'proj-dmg',
  'sword-dmg',
  'knives-dmg',
  'dagger-dmg',
  'smite-dmg',
  'beam-damage',
  'beam-heal',
  'bomb-damage',
  'cloud-damage',
  'combustion-damage',
  'comet-damage',
  'field-damage',
  'meteor-damage',
  'charge-dmg-multiplier',
  'whirl-dmg-multiplier',
  'dmg-per-mana',
  'heal',
  'mana-amount',
  // the poison's damage per tick (tweak/buffs/buffs.sval Warlock_poison NAME DMG)
  'dagger-poison',
  // combo: its window, and the regen its buffs give
  'combo-timer',
  'combo-heal-buff',
  'combo-mana-buff'
])

/**
 * HW2 build ranks and talents (custom/hw2/classes) whose flat damage or healing
 * grows past their ranks like AE's, by chain id. Their numbers aren't AE's
 * names, and a name can mean a multiplier elsewhere (`dmg-mul` is Dark Pact's
 * too), so only these chains' grow. The user's choice, 2026-12-16: the grenade
 * and twin daggers first, then every skill read at runtime.
 *
 * Left out: multipliers, chances and costs; Shining Knight's armor and Blade
 * Parry's block (too strong grown, the user); and skills whose ranks spawn a
 * copy of their summon with the numbers written in (custom/hw2/classes/summons.ts:
 * the wolf, the fiends, the Pressure Trap, Shadow Tendrils' stack), where an
 * added rank would spawn the last rank's copy. Tests hold every entry to a
 * real chain that names no baked copy.
 */
export const HW2_BUILD_GROWING: Readonly<Record<string, readonly string[]>> = {
  // paladin
  pal_mace_rank: ['dmg-mul'],
  pal_judgement_rank: ['dmg-mul'],
  pal_judgement_fire: ['fire-dmg'],
  pal_hammer_wrath: ['proj-wrath-dmg'],
  pal_pillars_rank: ['pillar-dmg'],
  pal_zealous_onslaught_rank: ['physical-dmg'],
  pal_zealous_onslaught_lance: ['lance-damage'],
  pal_lawbringer_guilt: ['guilt-dmg'],
  pal_shield_charge_armor: ['armor-dmg'],
  pal_mace_flames: ['int-dmg'],
  pal_lay_on_hands_rank: ['heal-amount'],
  // ranger
  ran_sword_rank: ['dmg-mul'],
  ran_entangle_rank: ['area-dmg'],
  ran_magic_arrows_ice: ['ice-dmg'],
  ran_rain_of_arrows_lightning: ['lightning-dmg'],
  ran_wind_weaver_rank: ['cyclone-dmg'],
  // rogue
  rog_grenade_rank: ['grenade-dmg', 'cluster-dmg'],
  rog_twin_daggers_rank: ['dmg-mul', 'dmg-blackjack-mul'],
  rog_lunge_rank: ['dash-damage'],
  rog_shadow_step_rank: ['ambush-dmg'],
  rog_smoke_cloud_poison: ['area-poison-dmg'],
  rog_whirling_death_rank: ['whirl-dmg'],
  rog_throwing_strong_arm: ['proj-str-dmg'],
  // warlock
  war_claws_rank: ['physical-dmg'],
  war_claws_poison: ['poison-dmg'],
  war_demons_tail_rank: ['physical-damage'],
  war_demons_tail_lightning: ['lightning-dmg'],
  war_ritual_rank: ['area-dmg'],
  war_soul_vortex_rank: ['vortex-dmg', 'vortex-dmg__poison'],
  war_soul_vortex_lightning: ['lightning-dmg'],
  war_dagger_cleave: ['dagger-cleave-dmg', 'dagger-cleave-dmg__poison'],
  war_dagger_rank: ['dagger-dmg__poison'],
  // wizard
  wiz_meteor_rank: ['meteor-dmg'],
  wiz_frost_nova_rank: ['nova-damage'],
  wiz_arc_lightning_rank: ['arc-damage'],
  wiz_wall_rank: ['wall-dmg', 'wall-volatile-dmg']
}

/** Whether an added tier of `chain` raises its number `name`. */
function grows(chain: PlayerChain, name: string): boolean {
  return GROWING_NUMBERS.has(name) || HW2_BUILD_GROWING[chain.id]?.includes(name) === true
}

/**
 * The numbers an added tier keeps at the stock top: a chance (100% dodge is
 * never being hit), a count of projectiles or spawns (lag), a speed (running
 * too fast to pick things up), a reach, a lifetime or duration, a slow.
 */
export const HELD_NUMBERS: ReadonlySet<string> = new Set([
  // chances
  'bash-chance',
  'block-chance',
  'crit-chance',
  'dodge-chance',
  'trigger-chance',
  // projectile and spawn counts
  'combo-nova-parts',
  'fan-projectiles',
  'flurry-waves',
  'flurry-per-revolution',
  'nova-flames',
  'proj-bolts',
  'projectiles-count',
  'sword-rays',
  'field-max-count',
  'proj-penetration',
  'fervor-buff',
  // speeds
  'movespeed-mul',
  'move-speed-mul',
  'proj-speed',
  'smite-speed-pen',
  'flurry-proj-delay',
  // reach
  'beam-range',
  'chain-range',
  'charge-dist',
  'growth-radius',
  'proj-radius',
  'smite-radius',
  'smoke-radius',
  'shield-arc',
  'sword-angledelta',
  'sword-angleoffset',
  'fan-spread',
  // lifetimes, durations and slows
  'proj-ttl',
  'unit-ttl',
  'whirl-duration',
  'cloud-duration',
  'intensity',
  'chain-buff',
  'combustion-buff',
  'cripple-buff',
  'growth-buff',
  'slow-buff',
  'nova-buff-1',
  'nova-buff-2'
])

/**
 * The shop of an HW2 preset: skills 2 and 3 owned; every chain with a growing
 * number sells {@link HW2_SHOP_TIERS} tiers, its held numbers flat past stock;
 * a chain with only held numbers stays at its stock tiers. A number in neither
 * set is held (tests keep both sets covering the snapshot).
 */
export function hw2Shop(data: PlayerData = STOCK_DATA): PlayerTweaks {
  const out: PlayerTweaks = {}
  for (const stems of Object.values(HW2_OWNED_SKILLS)) for (const stem of stems) out[unlockKey(stem)] = 1
  for (const file of data.skills) {
    for (const chain of file.chains) {
      if (!canAddTiers(chain)) continue
      const numbers = addedFieldSpecs(chain).filter((s) => s.kind !== 'cost')
      if (!numbers.some((s) => grows(chain, s.name))) continue
      out[levelsKey(chain.key)] = HW2_SHOP_TIERS
      for (const s of numbers) if (!grows(chain, s.name)) out[holdKey(chain.key, s.name)] = 1
    }
  }
  return out
}

/** Whether a chain key names a skill file root (sanity for {@link HW2_OWNED_SKILLS}). */
export function isRootChain(stem: string, data: PlayerData = STOCK_DATA): boolean {
  return data.chainByKey.get(stem)?.file.stem === stem
}
