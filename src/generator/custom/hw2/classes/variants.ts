/**
 * Hammerwatch 2's player classes as AE classes: each HW2 class becomes a class
 * mod (`hw2-wizard`) whose classes are its build variants (`hw2_wizard_frost`).
 * A variant has AE's shape: an attack, three actives and two passives, then the
 * AE twin class's misc and shared skills. Plan: docs/plans/hw2-classes.md.
 *
 * Plain data. HW2's own files are read and translated by `build.ts`.
 */

export type Hw2ClassId = 'paladin' | 'ranger' | 'rogue' | 'wizard' | 'warlock'

export type DamageElement = 'physical' | 'fire' | 'ice' | 'lightning' | 'poison' | 'pure'

/**
 * The elements a HW2 weapon deals, each with its share: what HW2's
 * `PlayerDamage` (a multiple of the weapon in hand) deals as AE's flat
 * `Damage`, the twin table's number split by these shares (the warlock's
 * dagger: half physical, half poison).
 */
export type WeaponElements = ReadonlyArray<{ element: DamageElement; share: number }>

export interface Hw2ClassBase {
  id: Hw2ClassId
  /** "Wizard" */
  label: string
  /**
   * AE's class closest to it, whose misc and shared skills, class icon and
   * colours the variants take: HW2's rogue is AE's thief.
   */
  aeTwin: string
  /**
   * The elements of HW2's starting weapons, by hand
   * (`tweak/items/equipment/equipment_start.inc`, `Modifiers::DamageAdd`). Their
   * damage isn't used: the twin table (table.ts) sets every number.
   */
  weapon: Readonly<Record<'main' | 'off', WeaponElements>>
}

export const HW2_CLASS_BASES: Readonly<Record<Hw2ClassId, Hw2ClassBase>> = {
  wizard: { id: 'wizard', label: 'Wizard', aeTwin: 'wizard', weapon: { main: [{ element: 'fire', share: 1 }], off: [{ element: 'ice', share: 1 }] } },
  paladin: { id: 'paladin', label: 'Paladin', aeTwin: 'paladin', weapon: { main: [{ element: 'physical', share: 1 }], off: [] } },
  ranger: { id: 'ranger', label: 'Ranger', aeTwin: 'ranger', weapon: { main: [{ element: 'physical', share: 1 }], off: [{ element: 'physical', share: 1 }] } },
  rogue: { id: 'rogue', label: 'Rogue', aeTwin: 'thief', weapon: { main: [{ element: 'physical', share: 1 }], off: [{ element: 'physical', share: 1 }] } },
  warlock: {
    id: 'warlock',
    label: 'Warlock',
    aeTwin: 'warlock',
    weapon: {
      main: [
        { element: 'physical', share: 0.5 },
        { element: 'poison', share: 0.5 }
      ],
      off: []
    }
  }
}

export interface Hw2Variant {
  /** `frost`: the class is `hw2_<base>_<id>` */
  id: string
  base: Hw2ClassId
  /** "Frost" */
  label: string
  /** skill file stems under HW2's `players/<base>/skills/`: the attack (Attack key) */
  attack: string
  /** Skill 1–3, in key order; the first is owned from the start */
  actives: readonly [string, string, string]
  /** bought in the shop's defence column */
  passives: readonly [string, string]
  /**
   * The main-hand weapon's element, where HW2 takes it from the weapon held:
   * the wizard's bolts.
   */
  element?: DamageElement
  /**
   * Talents (modifier-skill ids) the build leaves out. Of talents that block
   * each other, the first kept in file order stays and the rest go.
   */
  drop?: readonly string[]
  /** actives (Skill 2 or 3) owned from the start rather than bought */
  owned?: readonly string[]
  /**
   * Skills owned from the start after the passives, with no key of their own:
   * the warlock's Orb of Souls, whose Soul Essence his fiends and dagger spend
   * (in HW2 every warlock holds the orb).
   */
  extra?: readonly string[]
  /** Elemental Flux holds the build's `element` instead of cycling (flux.ts) */
  lockFlux?: true
}

/** Each class's HW2 dash: Skill 1 of every build (the user's choice, 2026-11-30). */
export const HW2_DASHES: Readonly<Record<Hw2ClassId, string>> = {
  wizard: 'wiz_phase_shift',
  ranger: 'ran_dodge_roll',
  paladin: 'pal_shield_charge',
  rogue: 'rog_lunge',
  warlock: 'war_dash'
}

/** Master Elementalist's three exclusive talents: a wizard build keeps its element's. */
const ELEMENTALIST = ['fire', 'ice', 'lightning'] as const
const elementalistOnly = (keep: (typeof ELEMENTALIST)[number]): string[] =>
  ELEMENTALIST.filter((e) => e !== keep).map((e) => `wiz_master_elementalist_${e}`)

function build(base: Hw2ClassId, id: string, label: string, attack: string, skills: [string, string], passives: [string, string], extra: Partial<Hw2Variant> = {}): Hw2Variant {
  return { id, base, label, attack, actives: [HW2_DASHES[base], skills[0], skills[1]], passives, ...extra }
}

/**
 * The builds (docs/plans/hw2-classes.md, settled with the user 2026-11-30):
 * every HW2 active is in at least one, and a skill may be in several. Left
 * out: the wizard's Arcane Grimoire, which casts the spell of the grimoire
 * item equipped (AE classes equip nothing).
 *
 * Swapped on the retry (2026-12-08), for skills left empty once attributes,
 * elemental resistance and stamina are gone: Elemental Ward (Frost) → Weaver of
 * Time, Arcane Intellect (Arcanist) → Arcanist, Nature's Blessing
 * (Beastmaster) → Wicked Sprouts, Towering Strength (Crusader, Bulwark) →
 * Shining Knight, Transmutation (Reaper; dexterity and intelligence per stack)
 * → Aura of Atrophy. Bulwark's Shield Block (its block is HW2's shield item's) and
 * Blessed Champion (an attribute multiplier) → Judgement and Lay on Hands: every
 * paladin build owns AE's own block (`HW2_AE_SKILLS`).
 *
 * Swapped on the build review (2026-12-10), for passives that pay per spell
 * cast or per mana spent, which AE's mana affords about once every 15–60 s
 * (a mana-spent passive procs at the regen rate, whatever the pool), or that
 * boost an element the build doesn't deal: Weaver of Time (Frost, Arcanist) →
 * Arcanist and Elemental Flux; Wicked Sprouts (Beastmaster, Wildwarden) →
 * Barkskin and Hunter; Nature's Scorn (+ice and lightning; Wildwarden deals
 * physical and poison) → Archer's Concentration; Inner Flame (Zealot) →
 * Crusader; Arcane Trickster (Bladedancer) → Assassin; Malevolent Casting
 * (Shadow, Hexer) → Dark Pact and Demonic Resolve. Every Elemental Flux holds
 * its build's element (flux.ts). The user: "Swap them all".
 *
 * Swapped on the play of all 20 (2026-12-10): the Demonologist's Possession
 * (half your health for more damage of your own hits, and silence, so no
 * summoning) → Demon's Tail, which slows and stuns for the fiends; its Dark
 * Pact (your own hits again) → Aura of Atrophy, which weakens enemies near you.
 */
export const HW2_VARIANTS: readonly Hw2Variant[] = [
  // Incanter's Cadence pays per spell cast, one every 15–20 s on AE's mana, so
  // Arcanist (it works on Arcane Bolt) takes its place; Comet turned the
  // meteor to ice, off the build's element; Flux holds fire (the user, 2026-12-09)
  build('wizard', 'fire', 'Fire', 'wiz_arcane_bolt', ['wiz_meteor', 'wiz_wall'], ['wiz_arcanist', 'wiz_master_elementalist'], {
    element: 'fire',
    drop: [...elementalistOnly('fire'), 'wiz_meteor_comet'],
    lockFlux: true
  }),
  build('wizard', 'frost', 'Frost', 'wiz_arcane_bolt', ['wiz_frost_nova', 'wiz_barrier'], ['wiz_master_elementalist', 'wiz_arcanist'], {
    element: 'ice',
    // its Barrier's ice talent, not the fire one the file lists first
    drop: [...elementalistOnly('ice'), 'wiz_barrier_fire', 'wiz_barrier_lightning'],
    lockFlux: true
  }),
  build('wizard', 'storm', 'Storm', 'wiz_arcane_bolt', ['wiz_arc_lightning', 'wiz_haste'], ['wiz_master_elementalist', 'wiz_arcanist'], {
    element: 'lightning',
    drop: elementalistOnly('lightning'),
    lockFlux: true
  }),
  // its bolts and Wall of Flames are fire, the class's own element
  build('wizard', 'arcanist', 'Arcanist', 'wiz_arcane_bolt', ['wiz_duplicate', 'wiz_wall'], ['wiz_arcanist', 'wiz_master_elementalist'], {
    element: 'fire',
    drop: elementalistOnly('fire'),
    lockFlux: true
  }),

  build('ranger', 'beastmaster', 'Beastmaster', 'ran_sword_swing', ['ran_summon_wolf', 'ran_wolf_pack'], ['ran_hunter', 'ran_barkskin']),
  build('ranger', 'marksman', 'Marksman', 'ran_bow_shot', ['ran_enchanted_arrows', 'ran_rain_of_arrows'], ['ran_marksman', 'ran_barkskin']),
  build('ranger', 'wildwarden', 'Wildwarden', 'ran_bow_shot', ['ran_entangle', 'ran_wind_weaver'], ['ran_hunter', 'ran_marksman'], {
    // Wind Slash powers Sword Slash; the Wildwarden fires Bow Shot
    drop: ['ran_wind_weaver_slash']
  }),
  build('ranger', 'stalker', 'Stalker', 'ran_sword_swing', ['ran_on_the_prowl', 'ran_entangle'], ['ran_hunter', 'ran_barkskin']),

  build('paladin', 'crusader', 'Crusader', 'pal_mace', ['pal_hammer', 'pal_judgement'], ['pal_crusader', 'pal_shining_knight']),
  build('paladin', 'guardian', 'Guardian', 'pal_mace', ['pal_lay_on_hands', 'pal_battle_banner'], ['pal_guardian_angel', 'pal_shining_knight']),
  build('paladin', 'zealot', 'Zealot', 'pal_mace', ['pal_zealous_onslaught', 'pal_pillars_of_justice'], ['pal_crusader', 'pal_lawbringer'], {
    // it turns on HW2's Shield Block, whose block is HW2's shield item's
    drop: ['pal_zealous_onslaught_shield']
  }),
  build('paladin', 'bulwark', 'Bulwark', 'pal_mace', ['pal_judgement', 'pal_lay_on_hands'], ['pal_guardian_angel', 'pal_shining_knight']),

  // Shadow Step is the Ambush blink (redesign.ts): a dash runs no skill actions, so the
  // lingering evasion it ran has nothing to run it
  build('rogue', 'assassin', 'Assassin', 'rog_twin_daggers', ['rog_shadow_step', 'rog_mortal_strike'], ['rog_assassin', 'rog_sneak_attack'], {
    drop: ['rog_shadow_step_lingering']
  }),
  build('rogue', 'saboteur', 'Saboteur', 'rog_throwing_knives', ['rog_grenade', 'rog_trap'], ['rog_poisoner', 'rog_evasion']),
  build('rogue', 'bladedancer', 'Bladedancer', 'rog_twin_daggers', ['rog_flurry_of_blades', 'rog_whirling_death'], ['rog_slice_and_dice', 'rog_assassin']),
  build('rogue', 'shade', 'Shade', 'rog_twin_daggers', ['rog_smoke_cloud', 'rog_throwing_knives'], ['rog_evasion', 'rog_sneak_attack']),

  // Orb of Souls is in no build: it deals nothing and only fed Soul Essence, which
  // Summon Fiends no longer needs (HW2_SKILL_TWEAKS). The user, 2026-12-01: "ditch it".
  // Explosive Demise sets the fiends' numbers their ranks set, and Infernal holds the skill's actions,
  // so it can't mutate the fiends (summons.ts): it isn't sold
  build('warlock', 'demonologist', 'Demonologist', 'war_dagger', ['war_summon_fiends', 'war_demons_tail'], ['war_aura', 'war_demonic_resolve'], {
    drop: ['war_summon_fiends_explosive']
  }),
  build('warlock', 'reaper', 'Reaper', 'war_dagger', ['war_soul_vortex', 'war_ritual'], ['war_soul_harvester', 'war_aura']),
  // Shadow Tendrils' flames talent swaps the tendrils' stacks, and the stacks carry their
  // numbers written in (summons.ts): owned, it would take the ranks' damage away
  build('warlock', 'shadow', 'Shadow', 'war_dagger', ['war_claws', 'war_shadow_tendrils'], ['war_dark_pact', 'war_aura'], {
    drop: ['war_shadow_tendrils_flames']
  }),
  build('warlock', 'hexer', 'Hexer', 'war_dagger', ['war_shadow_tendrils', 'war_demons_tail'], ['war_demonic_resolve', 'war_dark_pact'], {
    drop: ['war_shadow_tendrils_flames']
  })
]

/**
 * AE skills (paths in AE) each build of a class owns its own copy of, after its
 * passives: the paladin's block is AE's `pal_shield` (`Modifiers::BlockProjectile`),
 * not HW2's flat ShieldBlock (the user, 2026-12-01).
 */
export const HW2_AE_SKILLS: Readonly<Partial<Record<Hw2ClassId, readonly string[]>>> = {
  paladin: ['players/paladin/skills/pal_shield.sval']
}

/**
 * Talents no build sells, by id, with why: they pay off only against HW2's
 * monster kinds, which no AE monster carries (`tag has beast`, `boss`,
 * `superior`, `undead`: AE's units set none of them, beyond two Shaftlocke
 * crawlers' `undead`), so the gold bought nothing (the user, 2026-12-08: "its
 * pointless having them in the shop"). Executioner's `tag hasnt boss` holds on
 * every AE monster, so it would execute AE's bosses at 35%.
 */
export const HW2_DEAD_TALENTS: Readonly<Record<string, string>> = {
  ran_hunter_beasts: 'more damage to beasts: no AE monster is one',
  ran_hunter_big_game: 'more damage to bosses and elites: no AE monster is tagged either',
  pal_crusader_dauntless: 'triggers on bosses and elites: no AE monster is tagged either',
  pal_lay_on_hands_undead: 'damages undead: two AE monsters are',
  rog_assassin_execution: 'its boss guard holds on every AE monster, so it would execute bosses',
  rog_sneak_attack_debuff: 'more damage to enemies with a status: that check never applied in play (the Poisoner, 5 = 5)'
}

/** A change to one HW2 skill beyond the general translation, the user's call. */
export interface Hw2SkillTweak {
  /** every cooldown of the skill and its ranks, in ms */
  cooldown?: number
  /**
   * Stacks of this buff it no longer needs or spends: its `stop-conditional` on
   * them, its conditions on them and the `AddStacks` that take them go.
   */
  freeOf?: string
}

/**
 * By skill file stem. Summon Fiends works like AE's gargoyle and the Druid
 * mod's flowers (no cooldown, mana only), not on Soul Essence, which only Orb of
 * Souls fed (the user, 2026-12-01).
 */
export const HW2_SKILL_TWEAKS: Readonly<Record<string, Hw2SkillTweak>> = {
  war_summon_fiends: { cooldown: 0, freeOf: 'tweak/buffs/stacks_warlock.sval:orb' },
  // Flash Freeze keeps the nova's no cooldown: mana limits the spam (the user, 2026-12-11)
  wiz_frost_nova: { cooldown: 0 }
}

/** `hw2-wizard`: the class mod a base class's variants form. */
export function hw2ClassModId(base: Hw2ClassId): string {
  return `hw2-${base}`
}

/** `hw2_wizard_frost`: a variant's AE class id. */
export function hw2VariantClassId(v: Hw2Variant): string {
  return `hw2_${v.base}_${v.id}`
}

export function hw2VariantsOf(base: Hw2ClassId): Hw2Variant[] {
  return HW2_VARIANTS.filter((v) => v.base === base)
}
