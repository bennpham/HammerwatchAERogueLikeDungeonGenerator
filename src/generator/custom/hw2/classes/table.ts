/**
 * The twin table: AE's numbers for every Hammerwatch 2 skill in the 20 builds
 * (docs/plans/hw2-classes-balance.md, approved by the user 2026-12-08). Each
 * HW2 skill takes its numbers from a named AE skill in the same role (Arcane
 * Bolt ← Fireball); a number the table doesn't set keeps HW2's only where it
 * says why (`keep`). `balance.ts` reads it; a test fails on a number site
 * (`sites.ts`) it doesn't name.
 *
 * Where the doc gives a rule rather than a number, the rule is applied here:
 * - talents' and units' flat damage × the class's R (rule 4), rounded;
 * - damage HW2 computed from an attribute (`StatBasedDamage` on str, dex, int)
 *   × that attribute at HW2's level 1 × R: AE's StatBasedDamage reads only
 *   `str`/`dex`/`int` amounts, and AE classes have no attributes;
 * - damage HW2 added per player level (`stat lvl`) → 0 where the twin's number
 *   is the whole hit;
 * - a weapon multiple × the twin attack's base damage;
 * - a channel's (`PlayerSkillDirectionalChannelling`) mana cost is a tick's:
 *   AE charges it at every cast point and stops the channel when it can't pay,
 *   so the twin's cost goes over the channel's ticks (30 a tick ended Whirling
 *   Death and Zealous Onslaught after two or three, 2026-12-10).
 *
 * Plain data.
 */
import type { Hw2ClassId } from './variants'

/** HW2's value kept, and why. */
export interface Keep {
  keep: string
}

export const isKeep = (v: unknown): v is Keep => typeof v === 'object' && v !== null && 'keep' in v

/** A value as written: a number, or a vector (`0.05 0.4`). */
export type Num = number | string

/**
 * A chain site's AE values: the skill's base then each level it sells, or a
 * talent's levels. One value sets the base alone (or every talent level).
 */
export type Levels = readonly Num[]

export type SiteValue = Levels | Keep

export interface SkillBalance {
  /** the AE skill the numbers come from, or why there's none */
  twin: string
  /**
   * How many levels the skill's own ranks sell as (its `<id>_rank` talent):
   * HW2's ranks fold into them, or the last is copied out to them. Unset:
   * HW2's count.
   */
  levels?: number
  /** the skill's own sites by id (binds, `mana-cost`, `cooldown`), over its base and levels */
  skill?: Readonly<Record<string, SiteValue>>
  /** a talent's sites, by talent id and site id, over its levels */
  talents?: Readonly<Record<string, Readonly<Record<string, SiteValue>>>>
  /** the same skill in another role in one build (Shade's Throwing Knives are its Skill 3) */
  variants?: Readonly<Record<string, Omit<SkillBalance, 'variants'>>>
}

export interface ClassBalance {
  /** the class's talent damage ratio: AE's attack damage ÷ HW2's at level 1 (rule 4) */
  r: number
  skills: Readonly<Record<string, SkillBalance>>
  /**
   * Constants in the skills and in the units, buffs and actions they fire, by
   * site id (`players/ranger/units/wolf.inc#StatBasedDamage.amount`). A
   * unit's or buff's value is the class's: its skills share them. Also any
   * other number the table changes there (Battle Banner's buff).
   */
  constants: Readonly<Record<string, Num | Keep>>
}

/** HW2's shared status effects: its monsters inflict them too, so they stay as HW2 wrote them. */
const STATUS_EFFECTS: Readonly<Record<string, Keep>> = Object.fromEntries(
  ['bleeding#Damage.pure', 'bleeding#Damage.pure#2', 'bleeding_greater#Damage.pure', 'bleeding_greater#Damage.pure#2'].map((s) => [
    `tweak/buffs/status_effects.sval:${s}`,
    { keep: "HW2's shared bleed, which its monsters inflict too: 6–8 a tick is in AE's range" }
  ])
)

const PER_LEVEL = 0

/** A dash: AE's Charge, mana 10 and a short cooldown; its HW2 ranks only shortened the cooldown. */
const DASH = { twin: 'pal_charge', levels: 0, skill: { cooldown: [250], 'mana-cost': [10] } } as const

const WIZARD: ClassBalance = {
  r: 1.14,
  skills: {
    wiz_arcane_bolt: { twin: 'wiz_fireball', levels: 5, skill: { cooldown: [150], 'proj-damage': [16, 21, 26, 30, 35, 40] } },
    wiz_phase_shift: DASH,
    wiz_meteor: {
      twin: 'wiz_meteor (Meteor Strike: three of 60, as one)',
      levels: 2,
      skill: { 'mana-cost': [90], cooldown: [1000], 'meteor-dmg': [180, 240, 300], 'dmg-lvl': [PER_LEVEL] }
    },
    wiz_wall: {
      twin: 'wiz_draining_field',
      levels: 3,
      skill: { 'mana-cost': [35], cooldown: [8000], 'wall-dmg': [16, 24, 32, 38], 'wall-volatile-dmg': [8, 12, 16, 19] }
    },
    wiz_incanters_flow: {
      twin: 'none (passive); its regen per stack is a tenth of HW2’s: AE’s priest regen tops out at 1',
      talents: { wiz_incanters_regen: { 'stack-regen': ['0.05 0.4', '0.1 0.8', '0.15 1.2'] } }
    },
    wiz_frost_nova: { twin: 'wiz_ice_shard_nova', levels: 3, skill: { 'mana-cost': [50], cooldown: [0], 'nova-damage': [8, 11, 14, 17] } },
    wiz_barrier: {
      twin: 'wiz_frost_shield',
      levels: 2,
      skill: { 'mana-cost': [30], cooldown: [16000] },
      talents: { wiz_barrier_lightning: { 'lightning-damage': [17, 29, 46] } }
    },
    wiz_time: { twin: 'none (passive)', talents: { wiz_time_slow_aoe: { 'pure-dmg': [46, 68, 91] } } },
    wiz_arc_lightning: { twin: 'wiz_lightning_strike', levels: 3, skill: { 'mana-cost': [20], cooldown: [500], 'arc-damage': [22, 26, 30, 35] } },
    wiz_haste: { twin: 'none (a timed buff: HW2’s duration and cooldown)', levels: 2, skill: { 'mana-cost': [50], cooldown: [30000] } },
    wiz_duplicate: { twin: 'warlock_gargoyle', levels: 2, skill: { 'mana-cost': [35], cooldown: [15000], 'duplicate-ttl': [-1], 'duplicate-hits': [5, 7, 9] } }
  },
  constants: {
    'players/wizard/projectiles/frost_nova.unit#StatBasedDamage.amount': PER_LEVEL,
    'wiz_arc_lightning#StatBasedDamage.amount': PER_LEVEL,
    'wiz_arc_lightning#StatBasedDamage.amount#2': PER_LEVEL,
    // the copy's bolts: half of Arcane Bolt's 16
    'players/wizard/projectiles/duplicate_arcane_bolt.unit#PlayerDamage.mul': 8,
    'players/wizard/projectiles/duplicate_arcane_bolt.unit#PlayerDamage.mul#2': 8,
    'players/wizard/projectiles/duplicate_frost_nova.unit#Damage.ice': 17,
    'players/wizard/projectiles/duplicate_frost_nova.unit#StatBasedDamage.amount': PER_LEVEL,
    'players/wizard/units/duplicate.unit#Damage.lightning': 68,
    'players/wizard/units/duplicate.unit#Damage.lightning#2': 68,
    'players/wizard/skills/actions.sval:arc_lightning#Damage.lightning': 34,
    'players/wizard/skills/actions.sval:arc_lightning#Damage.lightning#2': 34,
    'tweak/buffs/buffs_wizard.sval:barrier_flameshield_1#Damage.fire': 6,
    'tweak/buffs/buffs_wizard.sval:barrier_flameshield_2#Damage.fire': 17,
    'tweak/buffs/buffs_wizard.sval:barrier_flameshield_3#Damage.fire': 34
  }
}

const RANGER: ClassBalance = {
  r: 0.72,
  skills: {
    ran_sword_swing: { twin: 'pal_mace', levels: 5, skill: { cooldown: [200], 'dmg-mul': [13, 20, 26, 33, 40, 46] } },
    ran_bow_shot: { twin: 'ranger_bow', levels: 5, skill: { cooldown: [120], 'proj-dmg': [12, 17, 22, 27, 32, 37] } },
    ran_dodge_roll: DASH,
    ran_summon_wolf: {
      twin: 'warlock_gargoyle (health HW2’s: a wolf can be hit, a gargoyle can’t)',
      levels: 2,
      skill: { 'mana-cost': [35], cooldown: [10000], 'wolf-dmg': [15, 20, 25], 'wolf-hp': [300, 500, 700] }
    },
    // each bite 5 physical and 5 ice: its HW2 strength and intelligence damage made flat
    ran_wolf_pack: { twin: 'warlock_gargoyle', levels: 2, skill: { 'mana-cost': [60], cooldown: [20000], 'str-dmg': [5], 'int-dmg': [5] } },
    ran_enchanted_arrows: {
      twin: 'ranger_flurry',
      levels: 3,
      skill: { 'mana-cost': [10], cooldown: [0], 'proj-dmg': [18, 24, 30, 36] },
      talents: { ran_magic_arrows_ice: { 'ice-dmg': [36, 50, 72] }, ran_magic_arrows_lightning: { 'lightning-dmg': [11, 22, 36] } }
    },
    ran_rain_of_arrows: {
      twin: 'ranger_flurry',
      levels: 2,
      skill: { 'mana-cost': [50], cooldown: [750], 'proj-dmg': [8, 11, 14] },
      talents: { ran_rain_of_arrows_lightning: { 'lightning-dmg': [36, 72, 144] } }
    },
    ran_entangle: {
      twin: 'ranger_overgrowth (it deals nothing; the damage and duration are HW2’s, × R)',
      levels: 3,
      skill: { 'mana-cost': [20], cooldown: [1000], 'area-dmg': [5, 8, 12, 17], 'area-poison-dmg': [0] },
      talents: { ran_entangle_poison: { 'area-poison-dmg': [6, 9, 13, 17] } }
    },
    ran_wind_weaver: { twin: 'paladin_holy_storm', levels: 2, skill: { 'mana-cost': [50], cooldown: [6000], 'cyclone-dmg': [10, 13, 16] } },
    ran_on_the_prowl: { twin: 'none (a timed buff: HW2’s duration and cooldown)', skill: { 'mana-cost': [35], cooldown: [20000] } }
  },
  constants: {
    ...STATUS_EFFECTS,
    'players/ranger/units/wolf.inc#StatBasedDamage.amount': PER_LEVEL,
    // Wicked Sprouts: HW2's per player level, here the doc's 8/12/16
    'players/ranger/skills/actions.sval:sprout_1#StatBasedDamage.amount': 8,
    'players/ranger/skills/actions.sval:sprout_2#StatBasedDamage.amount': 12,
    'players/ranger/skills/actions.sval:sprout_3#StatBasedDamage.amount': 16,
    // a quarter of the bow's 12
    'players/ranger/skills/actions.sval:splinter_shot_1#PlayerDamage.mul': 3,
    'players/ranger/skills/actions.sval:splinter_shot_2#PlayerDamage.mul': 3,
    'players/ranger/skills/actions.sval:splinter_shot_3#PlayerDamage.mul': 3,
    'players/ranger/projectiles/rain_of_arrows_thunder.unit#StatBasedDamage.amount': PER_LEVEL,
    // heals a tick, × R like talent damage
    'tweak/buffs/buffs_ranger.sval:entangle_heal_1#Heal.heal': 4,
    'tweak/buffs/buffs_ranger.sval:entangle_heal_2#Heal.heal': 9,
    'tweak/buffs/buffs_ranger.sval:entangle_heal_3#Heal.heal': 13,
    'tweak/buffs/buffs_ranger.sval:entangle_heal_4#Heal.heal': 17,
    // Natural Mending's health a second after a hit, for 3/4/5 s: HW2 grew the regen by
    // 100/150/200%, of AE's 0 (translate.ts flatRegen); a 50-health ranger heals 6/12/20
    'tweak/buffs/buffs_ranger.sval:barkskin_regen_1#Modifiers::AttribAdd.health-regen': 2,
    'tweak/buffs/buffs_ranger.sval:barkskin_regen_2#Modifiers::AttribAdd.health-regen': 3,
    'tweak/buffs/buffs_ranger.sval:barkskin_regen_3#Modifiers::AttribAdd.health-regen': 4,
    // dexterity 16 × 0.5/0.75/1 × R
    'players/ranger/projectiles/wind_slash_1.unit#DAMAGEMUL': 6,
    'players/ranger/projectiles/wind_slash_2.unit#DAMAGEMUL': 9,
    'players/ranger/projectiles/wind_slash_3.unit#DAMAGEMUL': 12
    // Storm Strider's bolt (Nature's Scorn), in no build since 2026-12-10: was
    // 'players/ranger/projectiles/storm_strider_thunder.unit#StatBasedDamage.amount': 6
  }
}

const PALADIN: ClassBalance = {
  r: 0.76,
  skills: {
    pal_mace: {
      twin: 'pal_mace',
      levels: 5,
      skill: { cooldown: [200], 'dmg-mul': [13, 20, 26, 33, 40, 46] },
      // intelligence 10 × 0.3/0.4/0.5 × R
      talents: { pal_mace_flames: { 'int-dmg': [2, 3, 4] } }
    },
    pal_shield_charge: { ...DASH, talents: { pal_shield_charge_armor: { 'armor-dmg': [23, 26, 30] } } },
    pal_hammer: {
      twin: 'thief_knife_fan',
      levels: 3,
      skill: { 'mana-cost': [15], cooldown: [500], 'proj-dmg': [30, 40, 50, 60], 'proj-int-dmg': [0], 'proj-str-dmg': [0] },
      // strength 18 × 0.3/0.4/0.5 × R
      talents: { pal_hammer_sundering: { 'proj-str-dmg': [4, 5, 7] }, pal_hammer_wrath: { 'proj-wrath-dmg': [19, 38, 57] } }
    },
    pal_judgement: {
      twin: 'wiz_ice_comet',
      levels: 3,
      skill: { 'mana-cost': [30], cooldown: [1000], 'dmg-mul': [50, 80, 110, 150] },
      talents: { pal_judgement_fire: { 'fire-dmg': [15, 23, 34, 49] } }
    },
    pal_lay_on_hands: {
      twin: 'priest_healing',
      levels: 3,
      skill: { 'mana-cost': [30], cooldown: [13000], 'heal-amount': [30, 40, 50, 60] },
      talents: { pal_lay_on_hands_undead: { 'undead-dmg': [76, 152, 304] } }
    },
    pal_battle_banner: { twin: 'none (its buff is the user’s +25/35/50%: constants)', levels: 2, skill: { 'mana-cost': [40], cooldown: [30000] } },
    pal_zealous_onslaught: {
      twin: 'pal_charge',
      levels: 3,
      // a channel: AE charges its cost at every 200 ms tick (rule: channel cost), 40 over the 4 s
      skill: { 'mana-cost': [2], cooldown: [10000], 'physical-dmg': [23, 26, 30, 33] },
      talents: { pal_zealous_onslaught_lance: { 'lance-damage': [38, 76, 114] } }
    },
    pal_pillars_of_justice: {
      twin: 'wiz_meteor (Meteor Strike)',
      levels: 2,
      skill: { 'mana-cost': [60], cooldown: [1000], 'pillar-dmg': [120, 160, 200] },
      talents: { pal_pillars_lightning: { 'lightning-dmg': [23, 53, 91] } }
    },
    pal_inner_flame: { twin: 'none (passive)', talents: { pal_inner_flame_fire: { 'fire-dmg': [30, 46, 76] } } },
    // 0.5/0.75/1 × the mace's 13
    pal_lawbringer: { twin: 'none (passive)', talents: { pal_lawbringer_guilt: { 'guilt-dmg': [7, 10, 13] } } }
  },
  constants: {
    'players/paladin/projectiles/hammer.inc#StatBasedDamage.amount': PER_LEVEL,
    'players/paladin/units/pillar_of_light.inc#StatBasedDamage.amount': PER_LEVEL,
    // Battle Banner: +25/35/50% damage and attack speed (the user, 2026-12-08; HW2's +10/20/30% did nothing in play)
    'tweak/buffs/buffs_paladin.sval:banner_1#dmg-mul': 1.25,
    'tweak/buffs/buffs_paladin.sval:banner_2#dmg-mul': 1.35,
    'tweak/buffs/buffs_paladin.sval:banner_3#dmg-mul': 1.5,
    'tweak/buffs/buffs_paladin.sval:banner_1#Modifiers::SpeedAdd.attack-speed': 0.25,
    'tweak/buffs/buffs_paladin.sval:banner_2#Modifiers::SpeedAdd.attack-speed': 0.35,
    'tweak/buffs/buffs_paladin.sval:banner_3#Modifiers::SpeedAdd.attack-speed': 0.5
  }
}

const ROGUE: ClassBalance = {
  r: 0.31,
  skills: {
    rog_twin_daggers: {
      twin: 'thief_knives',
      levels: 5,
      // the blackjack strike stays a quarter of the dagger's
      skill: { cooldown: [100], 'dmg-mul': [5, 7, 11, 15, 19, 23], 'dmg-blackjack-mul': [1, 2, 3, 4, 5, 6] }
    },
    rog_throwing_knives: {
      twin: 'wiz_ice_shard (the Saboteur’s attack)',
      levels: 5,
      skill: { cooldown: [80], 'proj-dmg': [8, 11, 14, 17, 21, 24], 'proj-str-dmg': [0] },
      // strength 12 × 0.2–0.8 × R rounds to 1/1/2/3; a quarter of the knife instead, so each level adds
      talents: { rog_throwing_strong_arm: { 'proj-str-dmg': [1, 2, 3, 4] } },
      variants: {
        shade: { twin: 'thief_knife_fan (the Shade’s Skill 3)', levels: 3, skill: { 'mana-cost': [15], cooldown: [100], 'proj-dmg': [10, 16, 23, 30], 'proj-str-dmg': [0] } }
      }
    },
    rog_lunge: { ...DASH, levels: 3, skill: { ...DASH.skill, 'dash-damage': [9, 10, 11, 13] } },
    // the cutting dash (redesign.ts): each enemy in its path, Mortal Strike's 50 at the start
    rog_shadow_step: { twin: 'none (a dash: HW2’s cooldown)', skill: { 'mana-cost': [30], cooldown: [20000], 'ambush-dmg': [40, 60, 80] } },
    rog_mortal_strike: { twin: 'wiz_ice_comet', levels: 2, skill: { 'mana-cost': [35], cooldown: [1000], 'dagger-dmg': [50, 80, 110] } },
    rog_grenade: {
      twin: 'thief_bomb',
      levels: 3,
      // the cluster bombs stay half the grenade's
      skill: { 'mana-cost': [20], cooldown: [100], 'grenade-dmg': [30, 43, 57, 72], 'cluster-dmg': [15, 22, 29, 36] },
      talents: { rog_grenade_incendiary: { 'area-dmg': [4, 6, 9, 12] } }
    },
    rog_trap: {
      twin: 'thief_bomb',
      levels: 3,
      // the bomb's 30 → 72, split 2:1 physical and lightning as HW2's
      skill: { 'mana-cost': [15], cooldown: [200], 'physical-dmg': [20, 29, 38, 48], 'lightning-dmg': [10, 14, 19, 24] }
    },
    rog_flurry_of_blades: { twin: 'thief_knife_fan', levels: 3, skill: { 'mana-cost': [20], cooldown: [1000], 'dagger-dmg': [10, 16, 23, 30] } },
    rog_whirling_death: {
      twin: 'paladin_holy_storm',
      levels: 2,
      // its knives: 0.5/0.75/1 × Knives' 5
      // a channel: AE charges its cost at every 250 ms tick (rule: channel cost), 30–36 over 2.5–3 s
      skill: { 'mana-cost': [3], cooldown: [10000], 'whirl-dmg': [10, 13, 16], 'proj-dmg': [3] },
      talents: { rog_whirling_death_knives: { 'proj-dmg': [3, 4, 5] } }
    },
    rog_smoke_cloud: {
      twin: 'thief_smoke_bomb',
      // one level, a 10 s cloud that stuns (redesign.ts): its ranks only lengthened it,
      // and would take Toxic Fumes' poison away (summons.ts lost)
      levels: 0,
      skill: { 'mana-cost': [25], cooldown: [30000], 'area-ttl': [10000], 'area-poison-dmg': [0] },
      talents: { rog_smoke_cloud_poison: { 'area-poison-dmg': [5, 8, 12] } }
    },
    rog_arcane_trickster: {
      twin: 'none (passive)',
      skill: { 'dmg-amount': [3, 5, 6] },
      talents: { rog_arcane_trickster_lightning: { 'lightning-dmg': [9, 16, 22] } }
    },
    // Coated Blades: the doc's 3/4/5 poison a hit (HW2's intelligence 10 × 0.2–0.4, not × R)
    rog_poisoner: { twin: 'none (passive)', talents: { rog_poisoner_attacks: { 'int-poison-mul': [3, 4, 5] } } },
    // 3/4/5 × Knives' 5
    rog_evasion: { twin: 'none (passive)', talents: { rog_evasion_counter: { 'counter-dmg': [15, 20, 25] } } }
  },
  constants: {
    ...STATUS_EFFECTS,
    'players/rogue/projectiles/rog_bomb_throw.inc#StatBasedDamage.amount': PER_LEVEL,
    'players/rogue/projectiles/rog_bomb_explode.inc#StatBasedDamage.amount': PER_LEVEL,
    'players/rogue/projectiles/rog_bomb_cluster_bomb.unit#StatBasedDamage.amount': PER_LEVEL,
    // Phantasmal Strike's rays: intelligence 10 × 1 × R (HW2's pure per point of intelligence; was 0 as if per level)
    'rog_mortal_strike#StatBasedDamage.amount': 15,
    'players/rogue/units/rog_trap.inc#StatBasedDamage.amount': PER_LEVEL,
    'players/rogue/units/rog_trap_toxic_cloud_1.unit#DAMAGE': 6,
    'players/rogue/units/rog_trap_toxic_cloud_2.unit#DAMAGE': 11,
    'players/rogue/units/rog_trap_toxic_cloud_3.unit#DAMAGE': 17,
    'tweak/buffs/buffs_rogue.sval:flurry_bolas_1#Damage.fire': 3,
    'tweak/buffs/buffs_rogue.sval:flurry_bolas_2#Damage.fire': 6,
    'tweak/buffs/buffs_rogue.sval:flurry_bolas_3#Damage.fire': 11,
    // Searing Knives (Arcane Trickster), in no build since 2026-12-10: was
    // 'players/rogue/projectiles/searing_knife_1.unit#DMG': 9,
    // the shadow's strikes: half of Knives' 5
    'players/rogue/units/shadow_rogue.unit#PlayerDamage.mul': 3,
    'players/rogue/units/shadow_rogue.unit#PlayerDamage.mul#2': 3,
    // health a second in the smoke, as Natural Mending's (translate.ts flatRegen): HW2's
    // +100/150/200% of AE's 0; its mana share stays, of the thief's 1 a second
    'tweak/buffs/buffs_rogue.sval:smoke_cloud_area_regen_1#Modifiers::AttribAdd.health-regen': 2,
    'tweak/buffs/buffs_rogue.sval:smoke_cloud_area_regen_2#Modifiers::AttribAdd.health-regen': 3,
    'tweak/buffs/buffs_rogue.sval:smoke_cloud_area_regen_3#Modifiers::AttribAdd.health-regen': 4,
    // Shadow Recuperation's regen went from the stealth stack to a buff of its own (redesign.ts), set below
    'rog_shadow_step#Modifiers::AttribAdd.health-regen': { keep: 'gone: its buff holds it (buffs_rogue.sval:shadow_step_recup_1)' },
    'rog_shadow_step#Modifiers::AttribAdd.mana-regen': { keep: 'gone: its buff holds it (buffs_rogue.sval:shadow_step_recup_1)' },
    'rog_shadow_step#Modifiers::AttribAdd.health-regen#2': { keep: 'gone: its buff holds it (buffs_rogue.sval:shadow_step_recup_2)' },
    'rog_shadow_step#Modifiers::AttribAdd.mana-regen#2': { keep: 'gone: its buff holds it (buffs_rogue.sval:shadow_step_recup_2)' },
    'rog_shadow_step#Modifiers::AttribAdd.health-regen#3': { keep: 'gone: its buff holds it (buffs_rogue.sval:shadow_step_recup_3)' },
    'rog_shadow_step#Modifiers::AttribAdd.mana-regen#3': { keep: 'gone: its buff holds it (buffs_rogue.sval:shadow_step_recup_3)' },
    // a fifth of HW2's 5/10/20 a second: AE's regen tops out at 1–2
    'tweak/buffs/buffs_rogue.sval:shadow_step_recup_1#Modifiers::AttribAdd.health-regen': 1,
    'tweak/buffs/buffs_rogue.sval:shadow_step_recup_1#Modifiers::AttribAdd.mana-regen': 1,
    'tweak/buffs/buffs_rogue.sval:shadow_step_recup_2#Modifiers::AttribAdd.health-regen': 2,
    'tweak/buffs/buffs_rogue.sval:shadow_step_recup_2#Modifiers::AttribAdd.mana-regen': 2,
    'tweak/buffs/buffs_rogue.sval:shadow_step_recup_3#Modifiers::AttribAdd.health-regen': 4,
    'tweak/buffs/buffs_rogue.sval:shadow_step_recup_3#Modifiers::AttribAdd.mana-regen': 4
  }
}

const WARLOCK: ClassBalance = {
  r: 0.5,
  skills: {
    war_dagger: {
      twin: 'warlock_dagger (split half physical, half poison, as HW2’s)',
      levels: 5,
      skill: { cooldown: [150], 'dagger-dmg': [9, 14, 20, 26, 32, 38] },
      // 1/1.25/1.5 × the dagger's 9
      talents: { war_dagger_cleave: { 'dagger-cleave-dmg': [9, 11, 14] } }
    },
    war_dash: { ...DASH, talents: { war_dash_heal: { 'heal-amount': { keep: 'a share of max health (HPBasedHeal): relative' } } } },
    war_summon_fiends: {
      twin: 'warlock_gargoyle',
      levels: 3,
      skill: { 'mana-cost': [10], cooldown: [0], 'fiend-hp': [100, 200, 300, 400], 'fiend-split-hp': [50] },
      talents: { war_summon_fiends_explosive: { 'explode-dmg': [10, 15, 23] } }
    },
    war_possession: { twin: 'none (it costs half your health; HW2’s duration and cooldown)', skill: { cooldown: [30000] } },
    war_soul_vortex: {
      twin: 'warlock_electrical_storm (cooldown = its longest duration)',
      levels: 2,
      skill: { 'mana-cost': [120], cooldown: [12000], 'vortex-dmg': [16, 28, 40] },
      talents: { war_soul_vortex_lightning: { 'lightning-dmg': [10, 20, 35] } }
    },
    war_ritual: {
      twin: 'wiz_meteor (Meteor Strike)',
      levels: 2,
      skill: { 'mana-cost': [50], cooldown: [10000], 'area-dmg': [150, 200, 250] },
      talents: { war_ritual_fire: { 'fire-dmg': [8, 13, 20] } }
    },
    war_claws: {
      twin: 'wiz_lightning_strike',
      levels: 3,
      skill: { 'mana-cost': [20], cooldown: [500], 'physical-dmg': [22, 26, 30, 35], 'poison-dmg': [0] },
      talents: { war_claws_poison: { 'poison-dmg': [10, 20, 33] } }
    },
    war_shadow_tendrils: {
      twin: 'wiz_ice_orb (cooldown = its longest duration)',
      levels: 2,
      skill: { 'mana-cost': [50], cooldown: [9000], 'tendril-dmg': [17, 23, 29] }
    },
    war_demons_tail: {
      twin: 'wiz_ice_comet',
      levels: 3,
      skill: { 'mana-cost': [25], cooldown: [1000], 'physical-damage': [50, 80, 110, 150] },
      // strength 12 × 1 × R
      talents: { war_demons_tail_fire: { 'fire-dmg': [5, 10, 15] }, war_demons_tail_lightning: { 'lightning-dmg': [13, 25, 38] }, war_demons_tail_strength: { 'str-dmg': [6] } }
    }
  },
  constants: {
    ...STATUS_EFFECTS,
    // the doc's bite of 8 (HW2's strength damage made flat); its second strike dexterity 10 × 0.25 × R
    'players/warlock/units/fiend.inc#StatBasedDamage.amount': 8,
    'players/warlock/units/fiend.inc#StatBasedDamage.amount#2': 1,
    // intelligence 18 × 0.25 × R
    'players/warlock/units/fiend_fireball.unit#StatBasedDamage.amount': 2,
    // Demonic Hellfire (Possession), in no build since 2026-12-10: was
    // 'players/warlock/units/hellfire_1.unit#FIRE_DMG': 20, then 40 and 60 (hellfire_2, _3)
    'players/warlock/units/soul_vortex.inc#Damage.lightning': 5,
    'players/warlock/units/ritual_area.inc#StatBasedDamage.amount': PER_LEVEL,
    'war_claws#StatBasedDamage.amount': PER_LEVEL,
    'war_claws#StatBasedDamage.amount#2': PER_LEVEL,
    // HW2: half your current mana as pure damage; AE has no damage from current mana, so about half of a
    // mid-fight pool (AE's warlock holds 75)
    'players/warlock/skills/actions.sval:malevolent#StatBasedDamage.amount': 20
  }
}

export const HW2_BALANCE: Readonly<Record<Hw2ClassId, ClassBalance>> = {
  wizard: WIZARD,
  ranger: RANGER,
  paladin: PALADIN,
  rogue: ROGUE,
  warlock: WARLOCK
}

/** A skill's row in one build: its own, with the build's role for it over it. */
export function skillBalance(base: Hw2ClassId, stem: string, variant: string): SkillBalance | undefined {
  const row = HW2_BALANCE[base].skills[stem]
  const own = row?.variants?.[variant]
  return own === undefined ? row : { ...row, ...own }
}
