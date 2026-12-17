/**
 * Elemental Flux (`wiz_master_elementalist`) held to one element. HW2's cycles
 * the wizard fire → ice → lightning, 8 s each, and adds damage to the element
 * of the moment only. A one-element build gained nothing two thirds of the
 * time while it glowed another element (the user, 2026-12-09: the Fire build's
 * Flux is locked to fire).
 *
 * The lock is a copy of the element's stack with no timer, so it never runs
 * out and never hands over to the next element, in a file of its own
 * (`LOCKED_FLUX_STACKS`): HW2's stacks file is the whole class's, and a build
 * that keeps the cycle still reads it. The build's copy of the skill adds and
 * boosts that stack; its Ascendancy talent keeps its spell on spent mana but
 * not its ranks, which only lengthened the element's turn.
 *
 * Pure.
 */
import { parseSval, writeSvalNode } from '../../../ae/sval'
import type { SvalNode } from '../../../ae/sval'
import { expandSvalMacros } from './macros'

export const FLUX_STACKS = 'tweak/buffs/stacks_wizard.sval'
export const LOCKED_FLUX_STACKS = 'tweak/buffs/stacks_wizard_locked.sval'

export type FluxElement = 'fire' | 'ice' | 'lightning'

export const isFluxElement = (e: string | undefined): e is FluxElement => e === 'fire' || e === 'ice' || e === 'lightning'

const stackId = (el: FluxElement): string => `master_elementalist_${el}`

/** The spell each Ascendancy casts on spent mana. */
const ASCENDANCY_SPELL: Readonly<Record<FluxElement, [cast: string, skill: string]>> = {
  fire: ['a Wall of Flames', 'Wall of Flames'],
  ice: ['a Frost Nova', 'Frost Nova'],
  lightning: ['an Arc Lightning', 'Arc Lightning']
}

const get = (n: SvalNode | undefined, name: string): SvalNode | undefined => n?.children.find((c) => c.name === name)
const textOf = (n: SvalNode | undefined, name: string): string | undefined => get(n, name)?.text.trim()
const classOf = (n: SvalNode): string | undefined => (n.tag === 'dict' ? textOf(n, 'class') : undefined)

function setText(n: SvalNode, name: string, text: string): void {
  const at = get(n, name)
  if (at !== undefined) at.text = text
  else n.children.push({ tag: 'string', name, text, children: [] })
}

const percent = (v: string | undefined): string => `${Math.round(Number(v ?? '0') * 100)}%`

/** HW2's `wiz_master_elementalist.sval`, held to `element`. */
export function lockElementalFlux(text: string, element: FluxElement): string {
  const root = parseSval(expandSvalMacros(text))
  const locked = `${LOCKED_FLUX_STACKS}:${stackId(element)}`
  const ownStack = `${FLUX_STACKS}:${stackId(element)}`
  const visit = (n: SvalNode): void => {
    // the element's turn has no length to change
    n.children = n.children.filter((c) => !(classOf(c) === 'Modifiers::ModifyStack' && /:master_elementalist_/.test(textOf(c, 'buff') ?? '')))
    for (const c of n.children) {
      // what starts the cycle starts the build's element, held
      if (classOf(c) === 'AddStacks' && /:master_elementalist_/.test(textOf(c, 'buff') ?? '')) setText(c, 'buff', locked)
      if (c.children.length === 0 && c.text.trim() === ownStack) c.text = locked
      visit(c)
    }
  }
  visit(root)
  // the other elements' boosts: their stacks never come
  const prune = (n: SvalNode): void => {
    n.children = n.children.filter((c) => !(classOf(c) === 'Modifiers::InjectModifiersIntoStack' && (textOf(c, 'buff') ?? '').startsWith(`${FLUX_STACKS}:master_elementalist_`)))
    n.children.forEach(prune)
  }
  prune(root)
  // the shop's number lines (numbers.ts): its description says them, and there's no cycle to time
  root.children = root.children.filter((c) => c.name !== 'description-params')

  const add = textOf(get(get(root, 'skill'), 'binds'), 'dmg-mul-add')
  const rank = (get(root, 'upgrades')?.children ?? []).map((u) => textOf(get(u, 'binds'), 'dmg-mul-add')).find((x) => x !== undefined)
  setText(root, 'description', `Your ${element} damage is always ${percent(add)} higher${rank === undefined ? '' : ` (${percent(rank)} at rank II)`}.`)

  const [cast, skill] = ASCENDANCY_SPELL[element]
  for (const t of get(root, 'modifier-skills')?.children ?? []) {
    if (textOf(t, 'id') !== `wiz_master_elementalist_${element}`) continue
    // its description says the mana
    t.children = t.children.filter((c) => c.name !== 'upgrades' && c.name !== 'description-params')
    let mana: string | undefined
    const find = (n: SvalNode): void => {
      if (classOf(n) === 'Modifiers::QuantityTriggerEffect' && textOf(n, 'trigger') === 'mana-spent') mana ??= textOf(n, 'quantity')
      n.children.forEach(find)
    }
    find(t)
    setText(t, 'description', `Every ${mana ?? 'so much'} mana you spend also casts ${cast}. Needs ${skill} learned.`)
  }
  return writeSvalNode(root)
}

/**
 * The stacks file of the locked elements: each HW2 element stack copied with
 * no timer (it never runs out) and nothing on losing it (no next element).
 */
export function lockedFluxStacks(stacksText: string, elements: readonly FluxElement[]): string {
  const list = parseSval(
    expandSvalMacros(stacksText)
      .replace(/<loader[^>]*>[^<]*<\/loader>/, '')
      .replace(/^\s*%\/\/.*$/gm, '')
  )
  const out: SvalNode[] = []
  for (const el of elements) {
    const hw2 = list.children.find((d) => textOf(d, 'id') === stackId(el))
    if (hw2 === undefined) throw new Error(`HW2's ${FLUX_STACKS} has no ${stackId(el)}`)
    out.push({ ...hw2, children: hw2.children.filter((c) => !['timer', 'lose-effects', 'display-timer-radius'].includes(c.name ?? '')) })
  }
  return `<loader>ActorBuffStackDef::LoadMultiple</loader>\n${writeSvalNode({ tag: 'array', text: '', children: out })}`
}
