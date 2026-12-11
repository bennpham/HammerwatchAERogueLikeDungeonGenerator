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
 * - **Shadow Step** (`rog_shadow_step`): the Ambush blink, a dash into one
 *   hard hit and a moment untouchable to get out.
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
 * `Stun` of `tweak/buffs/buffs.sval`) and the Ambush's escape (no damage
 * taken, faster: AE buffs have no invulnerability of their own).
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
`
  const at = buffsText.lastIndexOf('</svals>')
  if (at < 0) throw new Error(`HW2's ${ROGUE_BUFFS} doesn't end in </svals>`)
  return `${buffsText.slice(0, at)}${entry}${buffsText.slice(at)}`
}

// ---- Shadow Step: the Ambush blink -----------------------------------------

export const HW2_ROGUE_STACKS = 'tweak/buffs/stacks_rogue.sval'
const HW2_SHADOW_STEP = `${HW2_ROGUE_STACKS}:shadow_step`
export const AMBUSH_STACKS = 'tweak/buffs/stacks_rogue_ambush.sval'
const AMBUSH = `${AMBUSH_STACKS}:ambush`
const ESCAPE = `${ROGUE_BUFFS}:shadow_step_escape`
/** The hit out of the blink: × this, then × each rank's on top (2, 2.5, 3). */
const AMBUSH_MUL = 2
const AMBUSH_RANK_MUL = ['1.25', '1.5']
/** The way out after the hit, in ms: untouchable and faster. */
const ESCAPE_MS = 1500

const SHADOW_STEP_DESCRIPTION =
  'Blink forward out of the shadows. Your next hit within 5 seconds deals double damage, and landing it leaves you untouchable and faster for 1.5 seconds to get out.'

const dict = (children: SvalNode[]): SvalNode => ({ tag: 'dict', text: '', children })
const list = (name: string | undefined, children: SvalNode[]): SvalNode => {
  const n: SvalNode = { tag: 'array', text: '', children }
  if (name !== undefined) n.name = name
  return n
}
const damageMul = (mul: string): SvalNode => dict([scalar('string', 'class', 'Modifiers::Damage'), scalar('float', 'mul', mul)])
const injectIntoAmbush = (mods: SvalNode[]): SvalNode =>
  dict([scalar('string', 'class', 'Modifiers::InjectModifiersIntoStack'), scalar('string', 'buff', AMBUSH), list('modifiers', mods)])

/** Every literal name of HW2's Shadow Step stack, as the Ambush's. */
function renameStack(n: SvalNode): void {
  if (n.children.length === 0 && n.text.trim() === HW2_SHADOW_STEP) n.text = AMBUSH
  n.children.forEach(renameStack)
}

/**
 * HW2's `rog_shadow_step.sval` as the Ambush blink. HW2's vanishes from sight
 * for 5 s, which is engine code AE doesn't have: in AE it gave nothing until
 * its 20% evasion at the end (the user, 2026-12-10: "I'm always detected").
 * The user chose a blink in for a hard hit, then a moment untouchable to get
 * out of the mob: AE's dash (`Skills::Charge`, as the rogue's Lunge) that
 * ends in the Ambush stack (HW2's stack, its own copy: `ambushStack`). The
 * stack doubles your damage (×2.5, ×3 by rank) and goes on the first hit,
 * which gives the escape (`withRogueBuffs`). The ranks raise the damage, not
 * the stack's time. Its lingering evasion talent goes (the build drops it):
 * a dash has no skill actions for it to run.
 */
export function redesignShadowStep(text: string): string {
  const root = parseSval(expandSvalMacros(text))
  const d = get(root, 'description')
  if (d !== undefined) d.text = SHADOW_STEP_DESCRIPTION
  // the shop's number lines (numbers.ts): the hit's damage by rank for the stack's time
  const params = get(root, 'description-params')
  if (params !== undefined) {
    params.children = params.children.filter((c) => c.children[0]?.text.trim() !== 'duration')
    const muls = [AMBUSH_MUL, ...AMBUSH_RANK_MUL.map((m) => AMBUSH_MUL * Number(m))].map((m) => `x${m}`)
    params.children.unshift(list(undefined, ['ambush', '.skills.desc.params.damage', ...muls].map(item)))
  }
  renameStack(root)
  const skill = get(root, 'skill')
  if (skill === undefined) throw new Error(`HW2's rog_shadow_step has no skill`)
  const keep = (name: string): SvalNode | undefined => get(skill, name)
  const binds = keep('binds')
  if (binds !== undefined) binds.children = binds.children.filter((c) => c.name !== 'duration-add')
  const modifiers = keep('modifiers')
  if (modifiers === undefined) throw new Error(`HW2's rog_shadow_step has no modifiers`)
  // the stack's time is the stack's own: the ranks raise the damage instead
  const visit = (n: SvalNode): void => {
    n.children = n.children.filter((c) => classOf(c) !== 'Modifiers::ModifyStack')
    for (const c of n.children) {
      if (classOf(c) === 'Modifiers::InjectModifiersIntoStack' && textOf(c, 'buff') === AMBUSH) {
        const mods = get(c, 'modifiers')
        if (mods === undefined) continue
        // the hit that takes the stack away gives the escape
        for (const m of mods.children) {
          const effects = get(m, 'effects')
          if (classOf(m) === 'Modifiers::TriggerEffect' && effects !== undefined) {
            effects.children.push(dict([scalar('string', 'class', 'ApplyBuff'), scalar('bool', 'target-self', 'true'), scalar('string', 'buff', ESCAPE)]))
          }
        }
        mods.children.push(damageMul(String(AMBUSH_MUL)))
      }
      visit(c)
    }
  }
  visit(modifiers)
  const sound = 'event:/SFX/Character/Classes/rogue/shadow_step'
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
    scalar('int', 'dist', '96'),
    scalar('int', 'ray-num', '5'),
    scalar('int', 'ray-width', '24'),
    scalar('bool', 'stop-on-hit', 'false'),
    ...(binds === undefined ? [] : [binds]),
    modifiers,
    list('finish-effects', [
      dict([scalar('string', 'class', 'AddStacks'), scalar('bool', 'target-self', 'true'), scalar('string', 'buff', AMBUSH), scalar('int', 'stacks', '1')])
    ])
  ]
  // the ranks: more damage on the hit, nothing else
  const ranks = (get(root, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict')
  ranks.forEach((r, i) => {
    const mul = AMBUSH_RANK_MUL[i] ?? AMBUSH_RANK_MUL[AMBUSH_RANK_MUL.length - 1]
    r.children = r.children.filter((c) => c.name === 'skill-cost')
    r.children.push(list('modifiers', [list(undefined, [injectIntoAmbush([damageMul(mul)])])]))
  })
  return writeSvalNode(root)
}

/** HW2's Shadow Step stack as the Ambush's: its own id, and nothing on losing it (HW2's ran the skill's lingering action, which on AE's dash dashes again). */
export function ambushStack(hw2Stacks: string): string {
  const hw2 = stackEntries(hw2Stacks).find((e) => textOf(e, 'id') === 'shadow_step')
  if (hw2 === undefined) throw new Error(`HW2's ${HW2_ROGUE_STACKS} has no shadow_step stack`)
  const copy = parseSval(writeSvalNode(hw2))
  get(copy, 'id')!.text = 'ambush'
  copy.children = copy.children.filter((c) => c.name !== 'lose-effects')
  return stacksFile([copy])
}

/**
 * HW2's `rog_sneak_attack.sval` for the Assassin: its bonus (`ambush-mul`)
 * also lands on the hit out of the Ambush blink. HW2's lands on a foe that
 * hasn't noticed you, which in AE is only the first hit of a fight (the user,
 * 2026-12-10: the Assassin only; the Shade's stays HW2's).
 */
export function ambushSneakAttack(text: string): string {
  const root = parseSval(expandSvalMacros(text))
  const d = get(root, 'description')
  if (d !== undefined) d.text = "Your hits deal more damage to enemies that haven't noticed you, and to any enemy on the hit out of a Shadow Step."
  const first = get(get(root, 'skill')!, 'modifiers')?.children.find((c) => c.tag === 'array')
  if (first === undefined) throw new Error(`HW2's rog_sneak_attack has no modifiers`)
  first.children.push(dict([scalar('string', 'class', 'Modifiers::InjectModifiersIntoStack'), scalar('string', 'buff', AMBUSH), list('modifiers', [dict([scalar('string', 'class', 'Modifiers::Damage'), scalar('string', 'mul-bind', 'ambush-mul')])])]))
  return writeSvalNode(root)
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
  const root = parseSval(expandSvalMacros(text))
  let n = 0
  const visit = (node: SvalNode): void => {
    for (const c of node.children) {
      if (classOf(c) === 'Modifiers::DamageMulAdd' && c.children.every((k) => k.name === 'class' || k.name === 'poison')) {
        const add = Number(textOf(c, 'poison') ?? '0')
        c.children = [
          scalar('string', 'class', 'Modifiers::Damage'),
          list('conditional', [item('buff'), item('has tag'), item(POISON_TAG)]),
          scalar('float', 'mul', String(Math.round((1 + add) * 100) / 100))
        ]
        n++
      }
      visit(c)
    }
  }
  visit(root)
  if (n === 0) throw new Error(`HW2's rog_poisoner has no poison DamageMulAdd`)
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
