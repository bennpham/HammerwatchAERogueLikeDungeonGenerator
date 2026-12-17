/**
 * What AE's character selection shows for the HW2 builds
 * (`GUI/CreateCharacterWindow.as`): each class's `desc`, and on hover each of
 * its first six skills' `alt-name` and `alt-description`
 * (`PlayerClass.as`). PR #25 wrote none, so the screen was blank (the user,
 * 2026-12-08). One short line each, in AE's style ("A ranged attack with
 * splash damage."), with the twin table's numbers.
 *
 * Plain data.
 */
import type { Hw2ClassId } from './variants'

/** By variant class id (`hw2_wizard_fire`). */
export const HW2_BUILD_DESCS: Readonly<Record<string, string>> = {
  hw2_wizard_fire: 'Hammerwatch 2 wizard. Burns crowds with meteors and walls of flame.',
  hw2_wizard_frost: 'Hammerwatch 2 wizard. Freezes the field with novas and hides behind a barrier of ice.',
  hw2_wizard_storm: 'Hammerwatch 2 wizard. Chains lightning through packs, hastened to cast faster.',
  hw2_wizard_arcanist: 'Hammerwatch 2 wizard. Fights alongside a duplicate and walls foes in with flame.',
  hw2_ranger_beastmaster: 'Hammerwatch 2 ranger. A sword in hand and a wolf pack alongside.',
  hw2_ranger_marksman: 'Hammerwatch 2 ranger. Rains enchanted arrows from afar.',
  hw2_ranger_wildwarden: 'Hammerwatch 2 ranger. Roots foes in place and cuts them down with wind.',
  hw2_ranger_stalker: 'Hammerwatch 2 ranger. Hunts up close, quick and armored in bark.',
  hw2_paladin_crusader: 'Hammerwatch 2 paladin. Throws holy hammers and calls down judgement.',
  hw2_paladin_guardian: 'Hammerwatch 2 paladin. Heals with a touch and rallies allies under a banner.',
  hw2_paladin_zealot: 'Hammerwatch 2 paladin. Charges in and strikes with pillars of light.',
  hw2_paladin_bulwark: 'Hammerwatch 2 paladin. Hard to kill: judgement, healing and heavy armor.',
  hw2_rogue_assassin: 'Hammerwatch 2 rogue. Blinks in for one deadly hit, then slips out untouched.',
  hw2_rogue_saboteur: 'Hammerwatch 2 rogue. Throws knives and grenades, and lays traps.',
  hw2_rogue_bladedancer: 'Hammerwatch 2 rogue. A whirl of blades, faster with every stab.',
  hw2_rogue_shade: 'Hammerwatch 2 rogue. Stuns foes in smoke and evades what it cannot outrun.',
  hw2_warlock_demonologist: 'Hammerwatch 2 warlock. Summons fiends, and pins foes down for them with a demon’s tail.',
  hw2_warlock_reaper: 'Hammerwatch 2 warlock. Reaps souls with a vortex and a blood ritual.',
  hw2_warlock_shadow: 'Hammerwatch 2 warlock. Rends with abyssal claws and shadowy tendrils.',
  hw2_warlock_hexer: 'Hammerwatch 2 warlock. Binds foes in tendrils and lashes them with a demon’s tail.'
}

/** By variant class id and skill stem: a build's own hover line, where its skill works unlike the class's (a locked Flux). */
export const HW2_BUILD_BLURBS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  hw2_wizard_fire: {
    wiz_master_elementalist: 'Your fire damage is always 25% higher, 50% at rank II.'
  },
  hw2_wizard_frost: {
    wiz_master_elementalist: 'Your ice damage is always 25% higher, 50% at rank II.'
  },
  hw2_wizard_storm: {
    wiz_master_elementalist: 'Your lightning damage is always 25% higher, 50% at rank II.'
  },
  hw2_wizard_arcanist: {
    wiz_master_elementalist: 'Your fire damage is always 25% higher, 50% at rank II.'
  }
}

/** By class and skill file stem: the hover line of a skill in a build's first six. */
export const HW2_SKILL_BLURBS: Readonly<Record<Hw2ClassId, Readonly<Record<string, string>>>> = {
  wizard: {
    wiz_arcane_bolt: 'A fast bolt of the build’s element: 16 damage, up to 40.',
    wiz_phase_shift: 'Blink forward, slowing what you pass through.',
    wiz_meteor: 'Calls down a meteor: 180 fire and physical damage, up to 300.',
    wiz_wall: 'A wall of flames: 16 fire damage every half second, up to 38.',
    wiz_frost_nova: 'A ring of ice shards: 8 ice damage each, up to 17.',
    wiz_barrier: 'A barrier taking 40% less damage for 5 seconds (50% for 7), the rest paid from your mana, that slows attackers.',
    wiz_arc_lightning: 'Lightning that chains between foes: 22 damage, up to 35.',
    wiz_haste: 'Faster movement, attacks and casting for 8 seconds.',
    wiz_duplicate: 'A copy of yourself that fires bolts of 8, until it has taken 5 to 9 hits.',
    wiz_master_elementalist: 'Your element in turn deals 25% more damage, up to 50%.',
    wiz_incanters_flow: 'Casting builds stacks of cheaper, faster spells.',
    wiz_time: 'A chance for a spell to reset its cooldown.',
    wiz_arcanist: 'You slow down less while firing Arcane Bolt.'
  },
  ranger: {
    ran_sword_swing: 'A sword slash: 13 damage, up to 46.',
    ran_bow_shot: 'A bow shot: 12 damage, up to 37.',
    ran_dodge_roll: 'Roll away, moving faster for a moment.',
    ran_summon_wolf: 'A wolf companion: bites for 15, with 300 health.',
    ran_wolf_pack: 'A pack of spectral wolves that bite for 10.',
    ran_enchanted_arrows: 'Stored arrows of 18 damage, fired in a burst.',
    ran_rain_of_arrows: 'A rain of arrows: 8 damage each, up to 14.',
    ran_entangle: 'Roots foes in an area, hurting them over time.',
    ran_wind_weaver: 'A cyclone that follows you: 10 damage a tick, up to 16.',
    ran_on_the_prowl: 'Faster movement and attacks for 7 seconds.',
    ran_hunter: 'Hits can mark foes, making them easier to crit.',
    ran_growth: 'Casting grows thorns that hit nearby foes for 8.',
    ran_marksman: 'More bow damage while you go unhit.',
    ran_barkskin: 'Stacks of bark armor.',
    ran_forces_of_nature: 'More ice and lightning damage; crits can freeze.'
  },
  paladin: {
    pal_mace: 'A mace swing: 13 damage, up to 46.',
    pal_shield_charge: 'Charge with your shield, stunning what you hit.',
    pal_hammer: 'Throws a piercing hammer: 30 damage, up to 60.',
    pal_judgement: 'Holy judgement on an area: 50 damage, up to 150.',
    pal_lay_on_hands: 'Heals you for 30 at once, up to 60.',
    pal_battle_banner: 'A banner: 25% more damage and attack speed nearby, up to 50%.',
    pal_zealous_onslaught: 'Charge for up to 4 seconds, hitting all in the way for 23.',
    pal_pillars_of_justice: 'Pillars of light: 120 damage, up to 200, and blinds.',
    pal_crusader: 'Each kill speeds you up and adds damage for a while.',
    pal_shining_knight: 'More armor: +10, up to +40.',
    pal_guardian_angel: 'A burst of heavy damage makes you invulnerable for 4 seconds.',
    pal_inner_flame: 'Spells give your attacks more fire damage.',
    pal_lawbringer: 'A chance to disarm and silence what you hit.'
  },
  rogue: {
    rog_twin_daggers: 'Two quick stabs: 5 damage each, up to 23.',
    rog_throwing_knives: 'Throws a knife: 8 damage, up to 24.',
    rog_lunge: 'Lunge forward, stabbing for 9.',
    rog_shadow_step: 'Dash through enemies, cutting each for 40, up to 80, then slip out untouched.',
    rog_mortal_strike: 'A heavy strike on one foe: 50 damage, up to 110.',
    rog_grenade: 'A grenade: 30 damage, up to 72.',
    rog_trap: 'A pressure trap: 30 damage, up to 72, and cripples.',
    rog_flurry_of_blades: 'Three strikes of 10, evading while they last.',
    rog_whirling_death: 'Spin with blades out: 10 damage a tick, up to 16.',
    rog_smoke_cloud: 'A 10 second smoke cloud that stuns enemies inside.',
    rog_assassin: 'Critical hits deal 25% more, up to 100%.',
    rog_sneak_attack: 'A chance for any hit or spell to crit for double damage.',
    rog_poisoner: 'A poisoner: Coated Blades makes your attacks poison.',
    rog_evasion: 'A chance to evade attacks.',
    rog_slice_and_dice: 'Each hit stacks faster attacks.',
    rog_arcane_trickster: 'Your hits add fire and lightning damage.'
  },
  warlock: {
    war_dagger: 'A dagger stab: 9 damage, up to 38, half of it as poison a second.',
    war_dash: 'Step through shadow, untouchable while you move.',
    war_summon_fiends: 'Summons a fiend that bites for 8, with 100 health.',
    war_possession: 'Costs half your health: 100% more damage for 15 seconds.',
    war_soul_vortex: 'A vortex of souls: 16 damage a tick, up to 40.',
    war_ritual: 'A ritual that strikes the area after 3 seconds: 150, up to 250.',
    war_claws: 'Abyssal claws: 22 damage, up to 35.',
    war_shadow_tendrils: 'Tendrils that poison foes: 17 a second, up to 29.',
    war_demons_tail: 'A demon’s tail strike that slows and stuns: 50 damage, up to 150.',
    war_dark_pact: 'Deal 20% more damage, take 10% more.',
    war_demonic_resolve: 'Take less damage on low health.',
    war_soul_harvester: 'Kills can give Soul Essence for soul projectiles.',
    war_aura: 'Weakens enemies near you.',
    war_malevolent: 'Spending mana unleashes pure damage around you.'
  }
}

/**
 * Skills and talents whose HW2 description key HW2's own English file lacks,
 * by id: the shop showed the bare key (`.skills.paladin.spell_1.up3.desc`).
 */
export const HW2_MISSING_DESCS: Readonly<Record<string, string>> = {
  pal_hammer_return: 'The hammer flies back to you, hitting enemies again on its way. Its cooldown is 1 second longer.',
  war_dagger_bounce: 'Soul projectiles bounce to another enemy: once, then twice, then three times.'
}

/**
 * Descriptions in AE's terms, over HW2's, by skill or talent id (a talent's
 * levels show its text): HW2's spoke of stamina, which no build has. Haste's
 * stamina limit is gone from the skill too (translate.ts `dropStaminaGated`).
 */
export const HW2_AE_DESCS: Readonly<Record<string, string>> = {
  wiz_haste: 'Enter a hasted state that increases your Movement, Attack and Cast Speed.',
  wiz_shining_knight_grace: 'Increases your Movement Speed.',
  ran_bow_overdraw: 'Bow Shot can be charged for a longer time, increasing projectile speed and damage.',
  war_dark_pact_health: 'Your Health is increased, but your Mana is reduced.',
  // AE's poison is a buff that ticks (poison.ts): HW2's raised poison damage, or scaled it by intelligence
  rog_poisoner: 'Opens Coated Blades, which makes your attacks poison.',
  // a trigger heals now, as AE's warlock does (redesign.ts)
  rog_mortal_strike_leech: 'Each enemy your spells hit heals you.',
  rog_sneak_attack: 'Your attacks and spells have a chance to crit for double damage.',
  rog_evasion_counter: 'When you evade an attack, you strike the attacker back.',
  rog_mortal_strike_phantasmal: 'Mortal Strike also sends 7 phantom blades into a cone behind its target. Buying it again adds more waves.',
  rog_poisoner_attacks: 'Your attacks poison the enemies they hit.',
  // only the ranger takes the cut: the wolf's aura marks them (redesign.ts)
  ran_wolf_protective: 'You take less damage while close to your wolf.'
}

/**
 * A talent's shop numbers set by hand (numbers.ts), by talent or skill id and
 * HW2 line key: the values by level, or null to drop the line. For a line the
 * matcher can't tie to the table's number (one a unit or buff holds).
 */
export const HW2_TALENT_NUMBERS: Readonly<Record<string, Readonly<Record<string, readonly string[] | null>>>> = {
  // table.ts: 16 a tick → 24/32/38 (HW2's text showed two thirds of its bind)
  wiz_wall: { damage: ['16', '24', '32', '38'] },
  // the copy's bolts: table.ts constants
  wiz_duplicate: { damage: ['8'] },
  // the grenade (table.ts `grenade-dmg`); the trap, its physical and lightning together
  rog_grenade: { damage: ['30', '43', '57', '72'] },
  rog_trap: { damage: ['30', '43', '57', '72'] },
  // a tick: the cloud units' and the bolas buffs' table.ts constants
  rog_trap_toxic: { damage: ['6 poison a second', '11 poison a second', '17 poison a second'] },
  rog_flurry_of_blades_bolas: { damage: ['3', '6', '11'] },
  // its rays: table.ts constants
  rog_mortal_strike_phantasmal: { 'pure-dmg': ['15'] },
  // health and mana a second: table.ts constants (HW2's 5/10/20 a second was far past AE's regen)
  rog_shadow_step_heal: { 'regen-all': ['+1/s', '+2/s', '+4/s'] },
  rog_mortal_strike_leech: { 'life-leech': ['2 health a hit', '4 health a hit'] },
  // the cutting dash's damage to each enemy, by rank (redesign.ts)
  rog_shadow_step: { 'ambush-dmg': ['40', '60', '80'], 'mana-cost': ['30'] },
  // AE's poison, a second (poison.ts)
  rog_poisoner_attacks: { damage: ['3 poison a second', '4 poison a second', '5 poison a second'] },
  rog_smoke_cloud_poison: { damage: ['5 poison a second', '8 poison a second', '12 poison a second'] },
  war_claws_poison: { damage: ['10 poison a second', '20 poison a second', '33 poison a second'] },
  war_shadow_tendrils: { damage: ['17 poison a second', '23 poison a second', '29 poison a second'] },
  // a tick: table.ts constants
  ran_entangle_heal: { heal: ['4', '9', '13', '17'] },
  // health a second: table.ts constants (HW2's +100/150/200% of AE's regen of 0 was nothing)
  ran_barkskin_regen: { regen: ['+2/s', '+3/s', '+4/s'] },
  // the user's +25/35/50% (table.ts constants)
  pal_banner: { damage: ['+25%', '+35%', '+50%'], 'attack-speed': ['+25%', '+35%', '+50%'] },
  pal_lawbringer_guilt: { damage: ['7', '10', '13'] },
  // a bite, and the infernal fiend's fireball: table.ts constants
  war_summon_fiends: { damage: ['8'] },
  war_summon_fiends_infernal: { damage: ['2'] }
  // Demonic Hellfire (Possession), in no build since 2026-12-10: was 20/40/60 a tick
}
