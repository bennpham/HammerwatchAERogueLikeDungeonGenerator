/**
 * HW2 skills rewritten where AE has no way to do what HW2's did. Each pass is
 * text in, text out, run on HW2's file before the translation (as `flux.ts`
 * is), with its reason here.
 *
 * - **Crusader** (`pal_crusader`): HW2 boosts damage per stack through a
 *   `Modifiers::Damage` whose `mul` is a vector (1.02 at one stack, 1.4 at
 *   twenty). AE's `Damage` reads a float and never scales with stacks: the log
 *   said "'mul' needs to be float", and the stacks added nothing (2026-12-10).
 *   AE does scale a stack's own buff `dmg-mul` (a vector) by its stacks, and
 *   the player's damage reads it. So each level that sets HW2's vector gets a
 *   copy of the stack holding it (`CRUSADER_STACKS`), and the level names its
 *   copy.
 * - **Smoke Screen** (`rog_smoke_cloud`): a stun smoke, as AE's thief's.
 * - **Shadow Step** (`rog_shadow_step`): a dash that cuts through the mob,
 *   then a moment untouchable to get out.
 * - **Poisoner** (`rog_poisoner`): more damage to poisoned enemies.
 * - **Barrier** (`wiz_barrier`, the Frost build): the ice tank, a mana shield
 *   that slows attackers, and Ice Block's layers that each take a whole hit.
 *
 * Each pass says why below. Pure.
 */
import { parseSval, writeSvalNode } from '../../../ae/sval'
import type { SvalNode } from '../../../ae/sval'
import { expandSvalMacros } from './macros'
import { POISON_TAG } from './poison'

const get = (n: SvalNode | undefined, name: string): SvalNode | undefined => n?.children.find((c) => c.name === name)
const textOf = (n: SvalNode | undefined, name: string): string | undefined => get(n, name)?.text.trim()
const classOf = (n: SvalNode): string | undefined => (n.tag === 'dict' ? textOf(n, 'class') : undefined)
const scalar = (tag: string, name: string, text: string): SvalNode => ({ tag, name, text, children: [] })
/** An unnamed string in a list (`<s>…</s>`). */
const item = (text: string): SvalNode => ({ tag: 's', text, children: [] })

/** A stacks file's entries, as the tree reader takes them. */
export function stackEntries(text: string): SvalNode[] {
  return parseSval(
    expandSvalMacros(text)
      .replace(/<loader[^>]*>[^<]*<\/loader>/, '')
      .replace(/^\s*%\/\/.*$/gm, '')
  ).children
}

/** A stacks file of `entries`, as AE loads one. */
export function stacksFile(entries: SvalNode[]): string {
  return `<loader>ActorBuffStackDef::LoadMultiple</loader>\n${writeSvalNode({ tag: 'array', text: '', children: entries })}`
}

// ---- Crusader --------------------------------------------------------------

export const CRUSADER_STACKS = 'tweak/buffs/stacks_paladin_crusader.sval'
const HW2_PALADIN_STACKS = 'tweak/buffs/stacks_paladin.sval'
const CRUSADER_BIND = 'crusader-dmg'

export interface RedesignedCrusader {
  text: string
  /** HW2's damage vector by level, base first: each level's copy of the stack holds one */
  dmgMul: string[]
}

/** The skill's levels that set binds: the base, then each of its own upgrades. */
function levelBinds(root: SvalNode): SvalNode[] {
  const levels = [get(root, 'skill'), ...(get(root, 'upgrades')?.children ?? [])]
  return levels.map((l) => get(l, 'binds')).filter((b): b is SvalNode => b !== undefined)
}

/** HW2's `pal_crusader.sval`, its damage per stack in AE's stack `dmg-mul`. */
export function redesignCrusader(text: string): RedesignedCrusader {
  const root = parseSval(expandSvalMacros(text))
  const dmgMul: string[] = []
  for (const binds of levelBinds(root)) {
    const at = binds.children.findIndex((c) => c.name === CRUSADER_BIND)
    if (at < 0) continue
    dmgMul.push(binds.children[at].text.trim())
    binds.children[at] = scalar('string', 'crusader-stacks', `${CRUSADER_STACKS}:crusader_${dmgMul.length}`)
    // the base also named HW2's stack for the kill trigger: the copy is the level's
    binds.children = binds.children.filter((c, i) => i === at || c.name !== 'crusader-stacks')
  }
  if (dmgMul.length === 0) throw new Error(`HW2's pal_crusader sets no ${CRUSADER_BIND}`)
  // the injected Damage that read the vector: the stack's buff does it now
  const prune = (n: SvalNode): void => {
    n.children = n.children.filter((c) => {
      if (classOf(c) !== 'Modifiers::InjectModifiersIntoStack') return true
      const mods = get(c, 'modifiers')?.children ?? []
      return !mods.some((m) => classOf(m) === 'Modifiers::Damage' && textOf(m, 'mul-bind') === CRUSADER_BIND)
    })
    n.children.forEach(prune)
  }
  prune(root)
  // a list of modifiers left empty by that (a condition-and-modifier pair) goes
  const sweep = (n: SvalNode): void => {
    n.children.forEach(sweep)
    if (n.tag === 'array') n.children = n.children.filter((c) => !(c.tag === 'array' && c.name === undefined && c.children.length === 0))
  }
  sweep(root)
  return { text: writeSvalNode(root), dmgMul }
}

/** The Crusader stack's copies, one per level, each with its `dmg-mul`. */
export function crusaderStacks(hw2Stacks: string, dmgMul: readonly string[]): string {
  const hw2 = stackEntries(hw2Stacks).find((d) => textOf(d, 'id') === 'crusader')
  if (hw2 === undefined) throw new Error(`HW2's ${HW2_PALADIN_STACKS} has no crusader stack`)
  const out = dmgMul.map((mul, i) => {
    const copy = parseSval(writeSvalNode(hw2))
    get(copy, 'id')!.text = `crusader_${i + 1}`
    const buff = get(copy, 'buff')
    if (buff === undefined) throw new Error(`HW2's crusader stack has no buff`)
    buff.children = buff.children.filter((c) => c.name !== 'dmg-mul')
    buff.children.push(scalar('vec2', 'dmg-mul', mul))
    return copy
  })
  return stacksFile(out)
}

export { HW2_PALADIN_STACKS }

// ---- Smoke Screen ----------------------------------------------------------

export const SMOKE_CLOUD_INC = 'players/rogue/units/rog_smoke_cloud.inc'
export const ROGUE_BUFFS = 'tweak/buffs/buffs_rogue.sval'
const SMOKE_STUN = `${ROGUE_BUFFS}:smoke_cloud_stun`
/** The cloud's tick (its `freq`) is 500 ms: a stun a little longer holds until the next. */
const SMOKE_STUN_MS = 600

const SMOKE_DESCRIPTION =
  'Throws down a cloud of smoke for 10 seconds. Enemies inside are stunned, and you and your allies inside evade 20% of attacks.'

/**
 * HW2's `rog_smoke_cloud.sval`: the cloud stuns. HW2's smoke blocked enemies'
 * sight, which AE has no way to do: the user couldn't see in and the enemies
 * inside hit them (2026-12-10). The user chose AE's own thief smoke instead,
 * which stuns (`tweak/buffs/buffs.sval:thief_smoke_stun`). The table sells it
 * as one level (its ranks only lengthened the cloud, and a rank would take
 * Toxic Fumes' poison away: summons.ts `lost`).
 */
export function redesignSmokeCloud(text: string): string {
  const root = parseSval(expandSvalMacros(text))
  const d = get(root, 'description')
  if (d !== undefined) d.text = SMOKE_DESCRIPTION
  // its numbers are the description's
  root.children = root.children.filter((c) => c.name !== 'description-params')
  return writeSvalNode(root)
}

const AREA_BUFF = new RegExp(
  `(<dict>\\s*<string name="class">ApplyBuff</string>\\s*<string name="buff">${ROGUE_BUFFS.replace(/[./]/g, '\\$&')}:smoke_cloud_area</string>\\s*</dict>)`
)

/** The effects that stun the enemies in the cloud, then turn back to allies for what follows. */
const STUN_EFFECTS = `
			<dict>
				<float name="self-dmg">0</float>
				<float name="team-dmg">0</float>
				<float name="enemy-dmg">1</float>
			</dict>
			<dict>
				<string name="class">ApplyBuff</string>
				<string name="buff">${SMOKE_STUN}</string>
			</dict>
			<dict>
				<float name="self-dmg">1</float>
				<float name="team-dmg">1</float>
				<float name="enemy-dmg">0</float>
			</dict>`

/** HW2's `rog_smoke_cloud.inc`, its cloud stunning the enemies in it every tick. Null when it isn't. */
export function stunningSmokeCloud(text: string): string | null {
  if (!AREA_BUFF.test(text)) return null
  return text.replace(AREA_BUFF, (all) => `${all}${STUN_EFFECTS}`)
}

/**
 * HW2's rogue buffs file with the redesigns' buffs: the smoke's stun (AE's
 * `Stun` of `tweak/buffs/buffs.sval`), Shadow Step's escape (no damage
 * taken, faster: AE buffs have no invulnerability of their own) and Shadow
 * Recuperation's regen.
 */
export function withRogueBuffs(buffsText: string): string {
  const entry = `	<dict name="shadow_step_escape">
		<int name="duration">${ESCAPE_MS}</int>
		<bool name="debuff">false</bool>
		<vec2 name="dmg-taken-mul">0 0</vec2>
		<vec2 name="speed-mul">1.5 1.5</vec2>
	</dict>
	<dict name="smoke_cloud_stun">
		<array name="tags">
			<string>stun</string>
		</array>
		<int name="duration">${SMOKE_STUN_MS}</int>
		<bool name="debuff">true</bool>
		<string name="icon">special/icons/stun.unit</string>
		<float name="speed-mul">0</float>
		<bool name="disarm">true</bool>
		<bool name="silence">true</bool>
	</dict>
${recupBuffs()}`
  const at = buffsText.lastIndexOf('</svals>')
  if (at < 0) throw new Error(`HW2's ${ROGUE_BUFFS} doesn't end in </svals>`)
  return `${buffsText.slice(0, at)}${entry}${buffsText.slice(at)}`
}

// ---- Shadow Step: the cutting dash -------------------------------------------

const ESCAPE = `${ROGUE_BUFFS}:shadow_step_escape`
/** The way out after the dash, in ms: untouchable and faster. */
const ESCAPE_MS = 1500
/** Shadow Recuperation's regen after a Step, in ms. */
const RECUP_MS = 5000
/** Shadow Recuperation's health and mana a second by level: HW2's, which the table's constants set (table.ts). */
const RECUP_HW2 = [5, 10, 20]
/** The dash's length: further than Lunge's 80, through a pack. */
const STEP_DIST = 112

const SHADOW_STEP_DESCRIPTION =
  'Dash through your enemies, cutting every one in your path, then stay untouchable and faster for 1.5 seconds to get out.'
const RECUP_DESCRIPTION = 'Each spell you cast regenerates your health and mana for 5 seconds.'

/**
 * A talent level's own trigger, as AE's warlock heals on kills
 * (`warlock_kill_heal.sval`: `Modifiers::TriggerEffect`). In play a talent's
 * binds and its own finish effects never reached the skill (2026-12-11), but
 * a talent's modifiers do (Coordinated Attack). `target-self` as the warlock's:
 * AE's TriggerEffect otherwise aims its effects at the enemy (TriggerEffect.as),
 * which healed the enemy a spell hit (2026-12-11).
 */
const triggerLevel = (trigger: string, effects: SvalNode[]): SvalNode =>
  list('modifiers', [
    list(undefined, [dict([scalar('string', 'class', 'Modifiers::TriggerEffect'), scalar('string', 'trigger', trigger), scalar('bool', 'target-self', 'true'), list('effects', effects)])])
  ])

const dict = (children: SvalNode[]): SvalNode => ({ tag: 'dict', text: '', children })
const list = (name: string | undefined, children: SvalNode[]): SvalNode => {
  const n: SvalNode = { tag: 'array', text: '', children }
  if (name !== undefined) n.name = name
  return n
}
const applyBuff = (key: 'buff' | 'buff-bind', value: string): SvalNode =>
  dict([scalar('string', 'class', 'ApplyBuff'), scalar('bool', 'target-self', 'true'), scalar('string', key, value)])

/**
 * HW2's `rog_shadow_step.sval` as a cutting dash. HW2's vanishes from sight
 * for 5 s, which is engine code AE doesn't have: in AE it gave nothing until
 * its 20% evasion at the end (the user, 2026-12-10: "I'm always detected").
 * The first redesign, a blink whose next hit dealt double, added about 5 to
 * one dagger stab ("a blink that does absolutely fuck all"). The user chose a
 * dash through the mob instead: AE's `Skills::Charge` (as the rogue's Lunge)
 * cuts every enemy in its path once (`stop-on-hit` false: Charge.as keeps the
 * units it hit), its damage the table's `ambush-dmg` by rank (40/60/80), then
 * 1.5 s untouchable and faster (`withRogueBuffs`). Shadow Recuperation
 * regenerates health and mana for 5 s after each Step (a buff with its
 * modifiers, named by its levels' bind), with no longer cooldown: it only
 * adds. The lingering evasion talent goes (the build drops it): a dash has
 * no skill actions for it to run.
 */
export function redesignShadowStep(text: string): string {
  const root = parseSval(expandSvalMacros(text))
  const d = get(root, 'description')
  if (d !== undefined) d.text = SHADOW_STEP_DESCRIPTION
  // the shop's number lines (numbers.ts): the dash's damage by rank, not the stealth's time
  const params = get(root, 'description-params')
  if (params !== undefined) {
    params.children = params.children.filter((c) => c.children[0]?.text.trim() !== 'duration')
    params.children.unshift(list(undefined, ['ambush-dmg', '.skills.desc.params.damage', '1', '1.5', '2'].map(item)))
  }
  const skill = get(root, 'skill')
  if (skill === undefined) throw new Error(`HW2's rog_shadow_step has no skill`)
  const keep = (name: string): SvalNode | undefined => get(skill, name)
  const sound = 'event:/SFX/Character/Classes/rogue/shadow_step'
  // a weapon-damage bind, as Lunge's: the table writes it per element of the rogue's weapon
  const binds: SvalNode = { tag: 'dict', name: 'binds', text: '', children: [scalar('float', 'ambush-dmg', '1')] }
  skill.children = [
    scalar('string', 'class', 'Skills::Charge'),
    ...['skill-cost', 'cooldown', 'mana-cost'].map(keep).filter((c): c is SvalNode => c !== undefined),
    scalar('string', 'anim', 'dash 8'),
    scalar('string', 'anim-walk', 'dash 8'),
    scalar('string', 'dust-fx', 'effects/generic/actor/actor_dash_rogue.effect'),
    scalar('string', 'snd', sound),
    scalar('bool', 'blocking', 'false'),
    scalar('int', 'castpoint', '0'),
    scalar('string', 'speed', '18 - st * 10'),
    scalar('int', 'dist', String(STEP_DIST)),
    scalar('int', 'ray-num', '5'),
    scalar('int', 'ray-width', '24'),
    scalar('bool', 'stop-on-hit', 'false'),
    binds,
    list('hit-effects', [
      dict([scalar('string', 'class', 'PlayerDamage'), scalar('bool', 'melee', 'true'), scalar('bool', 'off-hand', 'false'), scalar('string', 'mul-bind', 'ambush-dmg')]),
      dict([scalar('string', 'class', 'PlaySound'), scalar('string', 'sound', 'event:/SFX/Effects/Attacks/hits/stab/stab_3')]),
      dict([
        scalar('string', 'class', 'SpawnEffect'),
        scalar('string', 'effect', 'effects/generic/impacts/impact_slash_1_cc.effect'),
        scalar('bool', 'clone-owner-params', 'true')
      ])
    ]),
    list('finish-effects', [applyBuff('buff', ESCAPE)])
  ]
  // the ranks: more damage, nothing else (the table writes it)
  for (const r of (get(root, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict')) r.children = r.children.filter((c) => c.name === 'skill-cost')
  // Shadow Recuperation: a buff after each Step, by level
  const recup = findById(root, 'rog_shadow_step_heal')
  if (recup !== undefined) {
    const rd = get(recup, 'description')
    if (rd !== undefined) rd.text = RECUP_DESCRIPTION
    const rp = get(recup, 'description-params')
    if (rp !== undefined) rp.children = rp.children.filter((c) => c.children[0]?.text.trim() !== 'cooldown')
    const levels = [get(recup, 'skill'), ...(get(recup, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict')].filter((l): l is SvalNode => l !== undefined)
    levels.forEach((l, k) => {
      l.children = l.children.filter((c) => c.name === 'skill-cost')
      // each spell cast gives the level's regen buff (neither a bind nor its own finish effects reached the Step in play)
      l.children.push(triggerLevel('castspell', [applyBuff('buff', `${ROGUE_BUFFS}:shadow_step_recup_${k + 1}`)]))
    })
  }
  return writeSvalNode(root)
}

/** Shadow Recuperation's buffs: none at 0, then each level's regen (HW2's numbers: the table's constants set AE's). */
function recupBuffs(): string {
  const none = `\t<dict name="shadow_step_recup_0">\n\t\t<int name="duration">1</int>\n\t\t<bool name="debuff">false</bool>\n\t</dict>\n`
  return (
    none +
    RECUP_HW2.map(
      (n, i) => `\t<dict name="shadow_step_recup_${i + 1}">
		<int name="duration">${RECUP_MS}</int>
		<bool name="debuff">false</bool>
		<string name="icon">special/icons/pray.unit</string>
		<array name="modifiers">
			<dict>
				<string name="class">Modifiers::AttribAdd</string>
				<float name="health-regen">${n}</float>
				<float name="mana-regen">${n}</float>
			</dict>
		</array>
	</dict>
`
    ).join('')
  )
}

// ---- Wolf Companion's talents ------------------------------------------------

export const WOLF_INC = 'players/ranger/units/wolf.inc'

// ---- the dash's bomb ----------------------------------------------------------

/** Lunge's grenade talent drops this bomb; HW2's damage is the Grenade skill's custom stat. */
export const BOMB_EXPLODE_INC = 'players/rogue/projectiles/rog_bomb_explode.inc'
/** The dash bomb's own damage: the Grenade's first level (table.ts `grenade-dmg`). */
export const DASH_BOMB_DMG = 30

/**
 * HW2's bomb reads `grenade_damage`, a custom stat only the Grenade skill
 * adds, so a build without Grenade dropped bombs for 0 from its dash. The
 * dash's copy (`%define DASH`) gets its own flat physical beside it; owning
 * Grenade still adds its stat on top, so the Saboteur loses nothing.
 */
export function dashBombInc(text: string): string | null {
  if (!text.includes('%if !DASH')) return null
  return text.replace(
    '%if !DASH',
    `%if DASH
					<dict>
						<string name="class">Damage</string>
						<int name="physical">${DASH_BOMB_DMG}</int>
					</dict>
%endif
%if !DASH`
  )
}
export const RANGER_BUFFS = 'tweak/buffs/buffs_ranger.sval'
const WOLF_COORDINATED = `${RANGER_BUFFS}:wolf_coordinated`
/** Protective Bond's damage taken by level: HW2's (`buffs_ranger.sval` WolfProtective). */
const WOLF_PROTECTION = ['0.9', '0.8', '0.7']
/** AE's own (special/icons/), so no file to carry */
export const WOLF_GUARDING_ICON = 'special/icons/protection.unit'
/** The mark every wolf gives the friends near it: Protective Bond reads it on the ranger. */
const WOLF_NEAR = `${RANGER_BUFFS}:wolf_near`
/** How near: 60 needed standing on the wolf in play (2026-12-11). */
const WOLF_NEAR_RANGE = '100'

/**
 * HW2's `ran_summon_wolf.sval`: Protective Bond and Coordinated Attack no
 * longer reach the wolf through the skill's binds. All three of the wolf's
 * talents set binds the wolf reads, and so do its ranks: AE gives a bind one
 * level's value, so a talent's took the rank's numbers away (summons.ts
 * `lost`), and only one talent can mutate the wolf instead. Vicious Bites
 * (the bleed chance) mutates it. The other two work from the ranger's side:
 *
 * - **Coordinated Attack**: every wolf marks what it bites
 *   (`wolf_coordinated`, a tag the wolf now applies without a bind, the icon
 *   gone so it shows nothing without the talent); the talent's damage bonus
 *   against marked targets stays the ranger's own modifier.
 * - **Protective Bond**: every wolf's aura marks the friends near it
 *   (`wolf_near`, `wolfInc`), and the talent's level cuts the ranger's
 *   damage taken while they carry the mark (`Modifiers::Armor` with
 *   `cond-target-self`, a level each in the same slot, so the level owned
 *   wins). Play showed the wolf's aura reaches the ranger but the ranger's
 *   `Modifiers::Aura` never marked the wolf (2026-12-11), so the cut is the
 *   ranger's alone. HW2's wolf read its share from `protection-buff`.
 */
export function redesignWolf(text: string): string {
  const root = parseSval(expandSvalMacros(text))
  const unbind = (level: SvalNode | undefined, names: readonly string[]): void => {
    const b = get(level, 'binds')
    if (b === undefined || level === undefined) return
    b.children = b.children.filter((c) => !names.includes(c.name ?? ''))
    if (b.children.length === 0) level.children = level.children.filter((c) => c !== b)
  }
  const levels = (t: SvalNode): SvalNode[] => [get(t, 'skill'), ...(get(t, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict')].filter((l): l is SvalNode => l !== undefined)
  // the wolf reads none of these now
  unbind(get(root, 'skill'), ['protection-buff', 'bleed-buff', 'coordinated-buff'])
  const coordinated = findById(root, 'ran_wolf_coordinated')
  if (coordinated === undefined) throw new Error(`HW2's ran_summon_wolf has no ran_wolf_coordinated talent`)
  for (const l of levels(coordinated)) unbind(l, ['coordinated-buff'])
  const protective = findById(root, 'ran_wolf_protective')
  if (protective === undefined) throw new Error(`HW2's ran_summon_wolf has no ran_wolf_protective talent`)
  levels(protective).forEach((l, k) => {
    unbind(l, ['protection-buff', 'damage-taken'])
    l.children = l.children.filter((c) => c.name !== 'modifiers')
    l.children.push(
      list('modifiers', [
        list(undefined, [
          dict([
            scalar('string', 'class', 'Modifiers::Armor'),
            scalar('float', 'dmg-taken-mul', WOLF_PROTECTION[k] ?? WOLF_PROTECTION[WOLF_PROTECTION.length - 1]),
            scalar('bool', 'cond-target-self', 'true'),
            list('conditional', [item('buff'), item('has'), item(WOLF_NEAR)])
          ])
        ])
      ])
    )
  })
  return writeSvalNode(root)
}

const WOLF_AURA = /<dict>\s*<array name="conditional">\s*<s>buff<\/s><s>has<\/s><s>tweak\/buffs\/buffs_ranger\.sval:ranger_protection<\/s>\s*<\/array>[\s\S]*?<string name="buff-bind">protection-buff<\/string>[\s\S]*?<\/dict>/
const WOLF_MARK = '<string name="buff-bind">coordinated-buff</string>'

/** HW2's `wolf.inc`: it marks what it bites without a bind, and marks the friends near it for Protective Bond. Null when it doesn't read those binds. */
export function wolfInc(text: string): string | null {
  if (!WOLF_AURA.test(text) || !text.includes(WOLF_MARK)) return null
  const aura = `<dict>
				<string name="class">CompositeActorAuraSkill</string>
				<string name="buff">${WOLF_NEAR}</string>
				<bool name="friendly">true</bool>
				<int name="freq">200</int>
				<int name="range">${WOLF_NEAR_RANGE}</int>
			</dict>`
  return text.replace(WOLF_AURA, () => aura).replace(WOLF_MARK, () => `<string name="buff">${WOLF_COORDINATED}</string>`)
}

/** HW2's ranger buffs with the wolf's nearness mark and the bite's mark shown by nothing. */
export function withRangerBuffs(buffsText: string): string {
  const mark = /(<dict name="wolf_coordinated">[\s\S]*?)\s*<string name="icon">[^<]*<\/string>([\s\S]*?<\/dict>)/
  if (!mark.test(buffsText)) throw new Error(`HW2's ${RANGER_BUFFS} has no wolf_coordinated with an icon`)
  // near a wolf shows AE's protection icon, so play can see the bond's reach (the user, 2026-12-11)
  const entries = `	<dict name="wolf_near">
		<int name="duration">250</int>
		<bool name="debuff">false</bool>
		<string name="icon">${WOLF_GUARDING_ICON}</string>
	</dict>
`
  const out = buffsText.replace(mark, (_all, head: string, tail: string) => `${head}${tail}`)
  const at = out.lastIndexOf('</svals>')
  if (at < 0) throw new Error(`HW2's ${RANGER_BUFFS} doesn't end in </svals>`)
  return `${out.slice(0, at)}${entries}${out.slice(at)}`
}

// ---- Poisoner ----------------------------------------------------------------

/**
 * HW2's `rog_poisoner.sval`: +10/20/30% poison damage (`Modifiers::
 * DamageMulAdd poison`). AE has that modifier, but no poison damage for it to
 * raise: AE's poison is a buff that ticks physical (poison.ts). So it raises
 * all your damage against poisoned enemies instead (those with a buff tagged
 * `poison`, as AE's own and the class's poisons are). AE tests a modifier's
 * condition on the enemy unless it says `cond-target-self` (Modifiers.mas).
 */
export function redesignPoisoner(text: string): string {
  // play (2026-12-11): a damage bonus against poisoned enemies never applied
  // (28 = 28 on a knife), so the passive's own bonus goes; Coated Blades, its
  // talent, poisons and stays
  const root = parseSval(expandSvalMacros(text))
  let n = 0
  const visit = (node: SvalNode): void => {
    const before = node.children.length
    node.children = node.children.filter((c) => !(classOf(c) === 'Modifiers::DamageMulAdd' && c.children.every((k) => k.name === 'class' || k.name === 'poison')))
    n += before - node.children.length
    for (const c of node.children) visit(c)
  }
  visit(root)
  if (n === 0) throw new Error(`HW2's rog_poisoner has no poison DamageMulAdd`)
  // nor its "Damage: +10%" line (its talents keep theirs)
  root.children = root.children.filter((c) => c.name !== 'description-params')
  return writeSvalNode(root)
}

/**
 * HW2's `rog_sneak_attack.sval`: enemies notice you later and an unaware one
 * takes 1.5–3× (`PlayerTargetedRange`, `SurpriseDamage`). In play (2026-12-11)
 * AE has no stealth worth playing, so the passive becomes AE's Marksman
 * (`players/ranger/skills/ran_marksman.sval`), the user's call: a crit chance of
 * 10/15/20/25% for attacks and spells, and crits dealing 2× (AE's 1.5×, spells
 * ×1.33 as the Marksman's `spell-crit-dmg`, attacks +0.5 to match). Each level
 * names its numbers outright.
 */
export const SNEAK_CRIT = ['0.1', '0.15', '0.2', '0.25']
/** the Marksman's spell crit multiplier, and the attack crit bonus that makes AE's 1.5× a 2× too */
export const SNEAK_CRIT_DMG = { spell: '1.33', attack: '0.5' }
export function redesignSneakAttack(text: string): string {
  const root = parseSval(expandSvalMacros(text))
  const skill = get(root, 'skill')
  if (skill === undefined) throw new Error(`HW2's rog_sneak_attack has no skill`)
  const levels = [skill, ...(get(root, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict')]
  if (levels.length !== SNEAK_CRIT.length) throw new Error(`HW2's rog_sneak_attack has ${levels.length} levels, not ${SNEAK_CRIT.length}`)
  levels.forEach((l, k) => {
    const chance = SNEAK_CRIT[k]
    l.children = l.children.filter((c) => c.name !== 'binds' && c.name !== 'modifiers')
    l.children.push(
      list('modifiers', [
        list(undefined, [
          dict([scalar('string', 'class', 'Modifiers::CriticalHit'), scalar('float', 'chance', chance), scalar('float', 'spell-chance', chance)]),
          dict([scalar('string', 'class', 'Modifiers::CritDamage'), scalar('float', 'attack-crit-dmg', SNEAK_CRIT_DMG.attack), scalar('float', 'spell-crit-dmg', SNEAK_CRIT_DMG.spell)])
        ])
      ])
    )
  })
  const params = parseSval(
    `<array name="description-params"><array><s>crit</s><s>.skills.desc.params.crit.chance</s>${SNEAK_CRIT.map((c) => `<s>${Math.round(Number(c) * 100)}%</s>`).join('')}</array></array>`
  )
  const at = root.children.findIndex((c) => c.name === 'description-params')
  if (at < 0) throw new Error(`HW2's rog_sneak_attack has no description-params`)
  root.children[at] = params
  return writeSvalNode(root)
}

/**
 * Evasion's counterattack (`rog_evasion_counter`), after translation: its hit
 * read its damage through the talent's `counter-dmg` bind and did nothing in
 * play (2026-12-11), as Life Leech's bind did. Each level gets its own trigger
 * with the damage written in (15/20/25, the table's).
 */
export function literalCounter(text: string): string {
  const root = parseSval(text)
  const counter = findById(root, 'rog_evasion_counter')
  if (counter === undefined) return text
  const levels = [get(counter, 'skill'), ...(get(counter, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict')].filter((l): l is SvalNode => l !== undefined)
  const first = get(levels[0], 'modifiers')
  if (first === undefined) throw new Error('rog_evasion_counter has no modifiers')
  let dmg: string | undefined
  levels.forEach((l) => {
    const binds = get(l, 'binds')
    dmg = binds?.children.find((c) => c.name === 'counter-dmg')?.text ?? dmg
    if (dmg === undefined) throw new Error('rog_evasion_counter sets no counter-dmg')
    if (binds !== undefined) binds.children = binds.children.filter((c) => c.name !== 'counter-dmg')
    if (binds !== undefined && binds.children.length === 0) l.children = l.children.filter((c) => c !== binds)
    const mods = JSON.parse(JSON.stringify(first)) as SvalNode
    let n = 0
    const visit = (node: SvalNode): void => {
      node.children = node.children.map((c) => {
        if (c.name === 'physical-bind' && c.text === 'counter-dmg') {
          n++
          return scalar('int', 'physical', String(Math.round(Number(dmg))))
        }
        return c
      })
      node.children.forEach(visit)
    }
    visit(mods)
    if (n === 0) throw new Error('rog_evasion_counter reads no counter-dmg')
    l.children = l.children.filter((c) => c.name !== 'modifiers')
    l.children.push(mods)
  })
  return writeSvalNode(root)
}

/**
 * HW2's `rog_mortal_strike.sval`: Life Leech read its share through a talent
 * bind (`Modifiers::SkillDamageLeeching life-bind`), which never healed in
 * play. AE's warlock heals by a trigger instead, so each enemy a spell hits
 * heals 2, then 4 (AE's health is tens: HW2's 2.5/5% of a 50–110 strike).
 */
export const MORTAL_LEECH_HEAL = ['2', '4']
export function redesignMortalStrike(text: string): string {
  const root = parseSval(expandSvalMacros(text))
  const leech = findById(root, 'rog_mortal_strike_leech')
  if (leech === undefined) throw new Error(`HW2's rog_mortal_strike has no rog_mortal_strike_leech talent`)
  const levels = [get(leech, 'skill'), ...(get(leech, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict')].filter((l): l is SvalNode => l !== undefined)
  levels.forEach((l, k) => {
    l.children = l.children.filter((c) => c.name !== 'binds' && c.name !== 'modifiers')
    l.children.push(triggerLevel('spellhit', [dict([scalar('string', 'class', 'Heal'), int('heal', MORTAL_LEECH_HEAL[k] ?? MORTAL_LEECH_HEAL[MORTAL_LEECH_HEAL.length - 1])])]))
  })
  return writeSvalNode(root)
}

// ---- Barrier: the Frost build's ice tank ------------------------------------

export const HW2_WIZARD_STACKS = 'tweak/buffs/stacks_wizard.sval'
export const FROST_BARRIER_STACKS = 'tweak/buffs/stacks_wizard_barrier.sval'
const BARRIER_RANKS = 3
/** What attackers get while the Barrier holds, by rank: AE's sorcerer's Frost Shield slow, then a short freeze. */
const BARRIER_CHILL = ['tweak/buffs/buffs.sval:sorc_frost_shield', 'tweak/buffs/buffs.sval:sorc_frost_shield', 'tweak/buffs/status_effects.sval:freeze_minor']
/** An ice layer's block: more than any hit, so the hit is gone (an `any` block, unlike a typed one, takes it to 0). */
const LAYER_BLOCK = 100000
/** The mana shield's `any` and `mana-cost`, equal: a point of mana a point of damage. */
const MANA_SHIELD = 1000
const HW2_BARRIER_REF = new RegExp(`^${HW2_WIZARD_STACKS.replace(/[./]/g, '\\$&')}:(barrier(?:_ice)?_\\d)$`)

const BARRIER_DESCRIPTION =
  'Conjures a protective barrier around yourself that reduces damage taken for a period. While it holds, the damage that gets through drains your mana before your health, and enemies that hit you are slowed (frozen at Barrier III).'
const ICE_BLOCK_DESCRIPTION =
  'Barrier also raises layers of ice. Each fully blocks one hit and freezes the attacker. The barrier stays up after the last layer breaks.'

const int = (name: string | undefined, text: string): SvalNode => {
  const n: SvalNode = { tag: 'int', text, children: [] }
  if (name !== undefined) n.name = name
  return n
}

/** Every literal name of HW2's barrier stacks, as the Frost build's copies'. */
function renameBarrier(n: SvalNode): void {
  if (n.children.length === 0) {
    const m = HW2_BARRIER_REF.exec(n.text.trim())
    if (m !== null) n.text = `${FROST_BARRIER_STACKS}:${m[1]}`
  }
  n.children.forEach(renameBarrier)
}

function findById(n: SvalNode, id: string): SvalNode | undefined {
  if (n.tag === 'dict' && textOf(n, 'id') === id) return n
  for (const c of n.children) {
    const f = findById(c, id)
    if (f !== undefined) return f
  }
  return undefined
}

/**
 * HW2's `wiz_barrier.sval` for the Frost build, the ice tank (the user,
 * 2026-12-10: "does the upgrade allow me to eventually not take damage?").
 * HW2's barrier only took 40–50% off for 5–7 s, and Ice Block's layers
 * blocked a flat 20/40/60 of a hit (AE leaves at least 1 of a typed block),
 * and took the barrier down with the last layer. Now the barrier also turns
 * the damage that gets through into mana spent (AE's `Modifiers::ShieldBlock`,
 * a block paid in mana) and slows its attackers, freezing them at rank III.
 * Ice Block's layers block a whole hit each, and the barrier stays up after
 * them: the talent's cast raises both (a talent's cast replaces the skill's in
 * AE). The stacks are the build's own copies (`frostBarrierStacks`).
 */
export function redesignBarrier(text: string): string {
  const root = parseSval(expandSvalMacros(text))
  const d = get(root, 'description')
  if (d !== undefined) d.text = BARRIER_DESCRIPTION
  renameBarrier(root)
  const ice = findById(root, 'wiz_barrier_ice')
  if (ice === undefined) throw new Error(`HW2's wiz_barrier has no wiz_barrier_ice talent`)
  const iceDesc = get(ice, 'description')
  if (iceDesc !== undefined) iceDesc.text = ICE_BLOCK_DESCRIPTION
  const params = get(ice, 'description-params')
  if (params !== undefined) params.children = params.children.filter((c) => c.children[0]?.text.trim() !== 'block')
  const skill = get(ice, 'skill')
  if (skill === undefined) throw new Error(`HW2's wiz_barrier_ice has no skill`)
  // the layers' block is the stack's own now, a whole hit at every level
  for (const level of [skill, ...(get(ice, 'upgrades')?.children ?? [])]) {
    const binds = get(level, 'binds')
    if (binds !== undefined) binds.children = binds.children.filter((c) => c.name !== 'block-amount')
  }
  const modifiers = get(skill, 'modifiers')
  if (modifiers !== undefined) {
    modifiers.children = modifiers.children.filter((c) => !(classOf(c) === 'Modifiers::InjectModifiersIntoStack' && textOf(c, 'buff-bind') === 'barrier-ice'))
    if (modifiers.children.length === 0) skill.children = skill.children.filter((c) => c !== modifiers)
  }
  const cast = get(get(skill, 'actions'), 'cast')
  const layers = cast?.children.findIndex((c) => classOf(c) === 'AddStacks' && textOf(c, 'buff-bind') === 'barrier-ice') ?? -1
  if (cast === undefined || layers < 0) throw new Error(`HW2's wiz_barrier_ice casts no barrier-ice stack`)
  cast.children.splice(
    layers,
    0,
    dict([scalar('string', 'class', 'AddStacks'), scalar('string', 'buff-bind', 'barrier'), scalar('bool', 'target-self', 'true'), int('stacks', '1')])
  )
  return writeSvalNode(root)
}

/**
 * The Frost build's barrier stacks, from HW2's: each rank's ice layers (no
 * damage taken off: the barrier's own stack does that), then each rank's
 * barrier with its mana shield and chill. The shield waits while a layer is
 * up, so a blocked hit costs no mana, and the layers come first in the file:
 * AE finds a stack a conditional names among those already loaded.
 */
export function frostBarrierStacks(hw2Stacks: string): string {
  const entries = stackEntries(hw2Stacks)
  const copyOf = (id: string): SvalNode => {
    const hw2 = entries.find((e) => textOf(e, 'id') === id)
    if (hw2 === undefined) throw new Error(`HW2's ${HW2_WIZARD_STACKS} has no ${id} stack`)
    const copy = parseSval(writeSvalNode(hw2))
    renameBarrier(copy)
    return copy
  }
  const modsOf = (stack: SvalNode): SvalNode => {
    const buff = get(stack, 'buff')
    if (buff === undefined) throw new Error(`HW2's ${textOf(stack, 'id')} stack has no buff`)
    let mods = get(buff, 'modifiers')
    if (mods === undefined) {
      mods = list('modifiers', [])
      buff.children.push(mods)
    }
    return mods
  }
  const ranks = Array.from({ length: BARRIER_RANKS }, (_, i) => i + 1)
  const layers = ranks.map((r) => {
    const stack = copyOf(`barrier_ice_${r}`)
    const buff = get(stack, 'buff')!
    buff.children = buff.children.filter((c) => c.name !== 'dmg-taken-mul')
    modsOf(stack).children.unshift(dict([scalar('string', 'class', 'Modifiers::Block'), int('any', String(LAYER_BLOCK))]))
    return stack
  })
  const noLayer = ranks.flatMap((r) => [item('buff stacks'), item(`${FROST_BARRIER_STACKS}:barrier_ice_${r}`), item('lt'), int(undefined, '1')])
  const barriers = ranks.map((r) => {
    const stack = copyOf(`barrier_${r}`)
    modsOf(stack).children.push(
      dict([
        scalar('string', 'class', 'Modifiers::ShieldBlock'),
        int('any', String(MANA_SHIELD)),
        int('mana-cost', String(MANA_SHIELD)),
        scalar('bool', 'cond-target-self', 'true'),
        list('conditional', noLayer.map((n) => ({ ...n }))),
        list('effects', [dict([scalar('string', 'class', 'ApplyBuff'), scalar('string', 'buff', BARRIER_CHILL[r - 1])])])
      ])
    )
    return stack
  })
  return stacksFile([...layers, ...barriers])
}
