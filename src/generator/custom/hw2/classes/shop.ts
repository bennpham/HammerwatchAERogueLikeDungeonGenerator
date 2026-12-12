/**
 * The AE-shaped shop for the HW2 builds (docs/plans/hw2-classes-balance.md,
 * rule 7 and each row's Shop column): a bought skill at its twin's price, its
 * ranks (its `<id>_rank` talent) in the twin's damage talent's levels and
 * prices. HW2's talents sell their own levels on AE's talent prices by column
 * level (`AE_TALENT_PRICES`).
 *
 * A price is `<category> <gold>` (`off3 2200`). Plain data.
 */
import type { Hw2ClassId } from './variants'

/** AE's secondary talents by column level 1–5 (from the survey of AE's own: off/def level 1–5). */
export const AE_TALENT_PRICES: readonly number[] = [500, 1200, 2000, 3000, 4000]

export interface SkillShop {
  /** what the skill sells for, if bought (Skill 2, Skill 3 and passives) */
  buy?: string
  /** its ranks' levels, comma-separated */
  levels?: string
  /** the same skill in another role in one build */
  variants?: Readonly<Record<string, Omit<SkillShop, 'variants'>>>
}

export const HW2_SHOP: Readonly<Record<Hw2ClassId, Readonly<Record<string, SkillShop>>>> = {
  wizard: {
    wiz_arcane_bolt: { levels: 'off1 650, off2 1600, off3 2700, off4 4500, off5 6000' },
    wiz_phase_shift: {},
    wiz_meteor: { buy: 'off3 2200', levels: 'off4 4000, off5 5000' },
    wiz_wall: { buy: 'off2 2000', levels: 'off3 2000, off4 3500, off5 4500' },
    wiz_frost_nova: { buy: 'def2 1300', levels: 'def3 2000, def4 3000, def5 4000' },
    wiz_barrier: { buy: 'def2 1000', levels: 'def3 2000, def4 3000' },
    wiz_arc_lightning: { buy: 'off2 1400', levels: 'off3 2400, off4 3200, off5 4500' },
    wiz_haste: { buy: 'def2 1200', levels: 'def3 2000, def4 3000' },
    wiz_duplicate: { buy: 'def2 900', levels: 'def3 2000, def4 3000' },
    wiz_master_elementalist: { buy: 'def2 1200' },
    wiz_incanters_flow: { buy: 'def2 1200' },
    wiz_time: { buy: 'def3 2000' },
    wiz_arcanist: { buy: 'def3 2000' }
  },
  ranger: {
    ran_sword_swing: { levels: 'off1 600, off2 1600, off3 2700, off4 3900, off5 5200' },
    ran_bow_shot: { levels: 'off1 700, off2 1600, off3 2700, off4 4000, off5 6000' },
    ran_dodge_roll: {},
    ran_summon_wolf: { buy: 'def2 900', levels: 'def3 2000, def4 3000' },
    ran_wolf_pack: { buy: 'off3 2200', levels: 'off4 3500, off5 4500' },
    ran_enchanted_arrows: { buy: 'off3 1800', levels: 'off3 2000, off4 3500, off5 4000' },
    ran_rain_of_arrows: { buy: 'off3 1800', levels: 'off4 3500, off5 4000' },
    ran_entangle: { buy: 'def2 900', levels: 'def3 1500, def4 2100, def5 2500' },
    ran_wind_weaver: { buy: 'off3 2200', levels: 'off4 2800, off5 3800' },
    ran_on_the_prowl: { buy: 'def2 1200' },
    ran_hunter: { buy: 'def2 1200' },
    ran_growth: { buy: 'off2 1200', levels: 'off3 1800, off4 3000' },
    ran_marksman: { buy: 'def3 2000' },
    ran_barkskin: { buy: 'def2 1200' },
    ran_forces_of_nature: { buy: 'def4 3000' }
  },
  paladin: {
    pal_mace: { levels: 'off1 600, off2 1600, off3 2700, off4 3900, off5 5200' },
    pal_shield_charge: {},
    pal_hammer: { buy: 'off2 1000', levels: 'off2 1700, off3 3100, off3 4300' },
    pal_judgement: { buy: 'off3 2200', levels: 'off3 1800, off4 2400, off5 3200' },
    pal_lay_on_hands: { buy: 'def2 700', levels: 'def3 1700, def4 2600, def5 3500' },
    pal_battle_banner: { buy: 'def3 1500' },
    pal_zealous_onslaught: { buy: 'off3 2200', levels: 'off3 2000, off4 2800, off5 3800' },
    pal_pillars_of_justice: { buy: 'off3 2200', levels: 'off4 4000, off5 5000' },
    pal_crusader: { buy: 'off3 2000' },
    pal_shining_knight: { buy: 'def2 1200' },
    pal_guardian_angel: { buy: 'def4 3000' },
    pal_inner_flame: { buy: 'def3 2000' },
    pal_lawbringer: { buy: 'def3 2000' }
  },
  rogue: {
    rog_twin_daggers: { levels: 'off1 700, off2 1700, off3 2800, off4 4100, off5 5400' },
    rog_throwing_knives: {
      levels: 'off1 700, off2 1600, off3 2700, off4 4500, off5 6000',
      variants: { shade: { buy: 'off2 700', levels: 'off2 1700, off3 3100, off3 4300' } }
    },
    rog_lunge: { levels: 'off1 500, off2 1200, off3 2000' },
    rog_shadow_step: { buy: 'def3 1200' },
    rog_mortal_strike: { buy: 'off3 2200', levels: 'off4 2400, off5 3200' },
    rog_grenade: { buy: 'off2 900', levels: 'off2 900, off3 2000, off3 3200' },
    rog_trap: { buy: 'def2 900', levels: 'def3 1500, def4 2100, def5 2500' },
    rog_flurry_of_blades: { buy: 'off2 1000', levels: 'off2 1700, off3 3100, off3 4300' },
    rog_whirling_death: { buy: 'off3 2200', levels: 'off4 2800, off5 3800' },
    // one level (table.ts): its ranks only lengthened the cloud
    rog_smoke_cloud: { buy: 'def3 1200' },
    rog_assassin: { buy: 'off4 3000' },
    rog_sneak_attack: { buy: 'off2 1200', levels: 'off3 2500, off4 4000, off5 5500' },
    rog_poisoner: { buy: 'off3 2000' },
    rog_evasion: { buy: 'def2 1200' },
    rog_slice_and_dice: { buy: 'off2 1200' },
    rog_arcane_trickster: { buy: 'off4 3000' }
  },
  warlock: {
    war_dagger: { levels: 'off1 700, off2 1600, off3 2700, off4 3900, off5 5200' },
    war_dash: {},
    war_summon_fiends: { buy: 'def2 900', levels: 'def3 2000, def4 3000, def5 4000' },
    war_possession: { buy: 'off4 3000' },
    war_soul_vortex: { buy: 'off3 2200', levels: 'off4 3500, off5 4500' },
    war_ritual: { buy: 'off3 2200', levels: 'off4 4000, off5 5000' },
    war_claws: { buy: 'off2 1400', levels: 'off3 2400, off4 3200, off5 4500' },
    war_shadow_tendrils: { buy: 'off3 2200', levels: 'off4 4000, off5 5000' },
    war_demons_tail: { buy: 'off2 1000', levels: 'off3 1800, off4 2400, off5 3200' },
    war_dark_pact: { buy: 'off2 1200' },
    war_demonic_resolve: { buy: 'def3 2000' },
    war_soul_harvester: { buy: 'off2 1200' },
    war_aura: { buy: 'def3 2000' },
    war_malevolent: { buy: 'off3 2000' }
  }
}

export interface Price {
  category: string
  cost: number
}

/** `off3 2200` read. */
export function parsePrice(s: string): Price {
  const [category, cost] = s.trim().split(/\s+/)
  return { category, cost: Number(cost) }
}

/** A skill's shop in one build: its own, with the build's role for it over it. */
export function skillShop(base: Hw2ClassId, stem: string, variant: string): { buy?: Price; levels: Price[] } | undefined {
  const row = HW2_SHOP[base][stem]
  if (row === undefined) return undefined
  const own = { ...row, ...(row.variants?.[variant] ?? {}) }
  return {
    ...(own.buy === undefined ? {} : { buy: parsePrice(own.buy) }),
    levels: own.levels === undefined ? [] : own.levels.split(',').map(parsePrice)
  }
}
