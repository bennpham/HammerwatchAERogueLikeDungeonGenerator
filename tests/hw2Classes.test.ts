import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseSval, writeSvalNode } from '../src/generator/ae/sval'
import type { SvalNode } from '../src/generator/ae/sval'
import { expandSvalMacros } from '../src/generator/custom/hw2/classes/macros'
import { bakeSummons } from '../src/generator/custom/hw2/classes/summons'
import { fixActorTags, plainText, translateSkill, translateUnit } from '../src/generator/custom/hw2/classes/translate'
import type { SkillContext } from '../src/generator/custom/hw2/classes/translate'
import { AE_TARGET_EFFECTS, SPENT_AFTER_CAST, buildHw2ClassMod, holdPastCast, hw2BuildGuides, parseLang, variantSkillPath } from '../src/generator/custom/hw2/classes/build'
import { hw2SkillSites } from '../src/generator/custom/hw2/classes/balance'
import { HW2_BALANCE, isKeep, skillBalance } from '../src/generator/custom/hw2/classes/table'
import { skillShop } from '../src/generator/custom/hw2/classes/shop'
import { HW2_AE_DESCS, HW2_BUILD_DESCS, HW2_SKILL_BLURBS, HW2_TALENT_NUMBERS } from '../src/generator/custom/hw2/classes/text'
import { numberLines, paramLines, withNumbers } from '../src/generator/custom/hw2/classes/numbers'
import type { ParamLine, ShownLine } from '../src/generator/custom/hw2/classes/numbers'
import type { Hw2ClassSources } from '../src/generator/custom/hw2/classes/build'
import { HW2_CLASS_BASES, HW2_DASHES, HW2_DEAD_TALENTS, HW2_VARIANTS, hw2VariantClassId, hw2VariantsOf } from '../src/generator/custom/hw2/classes/variants'
import type { Hw2ClassId } from '../src/generator/custom/hw2/classes/variants'
import { hw2CopyPlan } from '../src/main/custom/hw2/copy'
import { hw2Sources } from '../src/main/custom/hw2/detect'
import { stockSource } from '../src/main/stockAssets'
import { AE_ROOT, HAS_AE } from './aeInstall'
import { HAS_HW2, HW2_ROOT, danglingPaths } from './hw2Install'

const get = (n: SvalNode | undefined, name: string): SvalNode | undefined => n?.children.find((c) => c.name === name)
const text = (n: SvalNode | undefined, name: string): string | undefined => get(n, name)?.text.trim()

describe('the SVAL block macros', () => {
  it('expands parametrised blocks and drops %// lines', () => {
    const src = ['%defblock Spawn DELAY OFFSET', '<dict><int name="delay">%%DELAY%%</int><vec2 name="offset">%%OFFSET%%</vec2></dict>', '%endblock', '<array>', '%// a note', '%block Spawn 1000 "0 0"', '</array>'].join('\n')
    expect(expandSvalMacros(src)).toBe('<array>\n<dict><int name="delay">1000</int><vec2 name="offset">0 0</vec2></dict>\n</array>')
  })

  it('refuses what it does not know', () => {
    expect(() => expandSvalMacros('%block Nowhere')).toThrow(/never defined/)
    expect(() => expandSvalMacros('%include "x"')).toThrow(/unexpected directive/)
  })
})

const LANG = new Map([
  ['skills.test.name', 'Test Bolt'],
  ['skills.test.desc', 'Hits %c-highlight%hard\\d.'],
  ['skills.test.up1.name', 'Big'],
  ['skills.test.up2.name', 'Small']
])

const SKILL = `<dict>
  <string name="name">.skills.test.name</string>
  <string name="type-name">.skills.type.mainhand.attack</string>
  <string name="description">.skills.test.desc</string>
  <array name="description-params"><array><s>damage</s><s>x</s></array></array>
  <string name="id">test_bolt</string>
  <string name="tier">adept</string>
  <int name="starting-level">1</int>
  <dict name="skill">
    <string name="class">Skills::PlayerSkillDirectional</string>
    <int name="skill-cost">2</int>
    <int name="stamina-cost">10</int>
    <dict name="binds"><float name="proj-damage">1.5</float><int name="other">3</int></dict>
    <dict name="actions"><array name="hit">
      <dict><string name="class">PlayerDamage</string><bool name="off-hand">true</bool><float name="mul">2</float></dict>
      <dict><string name="class">GivePercentageStamina</string></dict>
    </array></dict>
  </dict>
  <array name="upgrades">
    <dict><int name="skill-cost">3</int><dict name="binds"><float name="proj-damage">2</float></dict></dict>
    <dict><int name="skill-cost">4</int><dict name="binds"><float name="proj-damage">2.5</float></dict></dict>
  </array>
  <array name="modifier-skills">
    <dict>
      <string name="name">.skills.test.up1.name</string>
      <string name="id">test_big</string>
      <dict name="skill"><int name="skill-cost">2</int><dict name="binds"><int name="other">4</int></dict></dict>
      <array name="upgrades"><dict><int name="skill-cost">3</int><dict name="binds"><int name="other">5</int></dict></dict></array>
    </dict>
    <dict>
      <string name="name">.skills.test.up2.name</string>
      <string name="id">test_small</string>
      <string name="tier">master</string>
      <array name="blocked-by-skills"><s>test_big</s></array>
      <dict name="skill"><int name="skill-cost">1</int><dict name="binds"><int name="other">6</int></dict></dict>
    </dict>
    <dict>
      <string name="id">test_needs_small</string>
      <dict name="skill"><dict name="binds"><int name="other">7</int></dict></dict>
      <array name="required-skills"><s>test_small</s></array>
    </dict>
    <dict>
      <string name="id">test_dropped</string>
      <dict name="skill"><dict name="binds"><int name="other">8</int></dict></dict>
    </dict>
    <dict>
      <string name="id">test_strength</string>
      <dict name="skill"><array name="modifiers"><array><dict><string name="class">Modifiers::StatAdd</string><string name="str-bind">str-up</string></dict></array></array><dict name="binds"><int name="str-up">5</int></dict></dict>
    </dict>
    <dict>
      <string name="id">test_armor</string>
      <dict name="skill"><array name="modifiers"><array><dict><string name="class">Modifiers::ArmorAdd</string><int name="armor">3</int><string name="fire-bind">res</string><int name="ice">5</int></dict><dict><string name="class">Modifiers::ConvertStat</string><string name="from">dex</string><string name="to">armor</string><string name="mul-bind">dex-armor</string><bool name="add">true</bool></dict><dict><string name="class">Modifiers::ConvertStat</string><string name="from">health</string><string name="to">health</string><float name="mul">1.2</float></dict></array></array><dict name="binds"><float name="dex-armor">0.5</float><int name="res">10</int></dict></dict>
    </dict>
    <dict>
      <string name="id">test_flow</string>
      <dict name="skill"><array name="modifiers"><array><null /></array><array><dict><string name="class">Modifiers::InjectModifiersIntoStack</string><string name="buff">tweak/buffs/stacks_rogue.sval:x</string><array name="modifiers"><dict><string name="class">Modifiers::AttribAdd</string><string name="stamina-regen-bind">flow</string></dict></array></dict></array></array><dict name="binds"><float name="flow">0.2</float></dict></dict>
    </dict>
    <dict>
      <string name="id">test_trade</string>
      <dict name="skill"><array name="modifiers"><array><dict><string name="class">Modifiers::SkillCost</string><string name="skill-id">test_bolt</string><float name="mana-mul">0</float><string name="stamina-mul-bind">trade</string></dict><dict><string name="class">Modifiers::SkillDamageLeeching</string><string name="skill-id">test_bolt</string><string name="stamina-bind">leech</string></dict></array></array><dict name="binds"><float name="trade">1</float><float name="leech">0.05</float></dict></dict>
    </dict>
    <dict>
      <string name="id">test_ward</string>
      <dict name="skill"><array name="modifiers"><array><dict><string name="class">Modifiers::ArmorAdd</string><string name="lightning-bind">ward</string></dict><dict><string name="class">Modifiers::ArmorPenetration</string><string name="ice-penetration-bind">ward</string></dict><dict><string name="class">Modifiers::ConvertStat</string><string name="from">ResistanceFire</string><string name="to">ResistanceFire</string><float name="mul">1.2</float></dict></array></array><dict name="binds"><int name="ward">10</int></dict></dict>
    </dict>
  </array>
</dict>`

const CTX: SkillContext = {
  lang: LANG,
  stem: 'test_bolt',
  elements: { main: [{ element: 'ice', share: 1 }], off: [{ element: 'physical', share: 1 }] },
  row: { twin: 'wiz_fireball', skill: { 'proj-damage': [15, 20, 25], cooldown: [150] }, talents: { test_big: { other: [9, 11] } } },
  constants: { 'test_bolt#PlayerDamage.mul': 60 },
  applied: new Set(),
  owned: false,
  column: 'off',
  drop: new Set(['test_dropped']),
  unitWeaponBinds: new Map([['proj-damage', 'main']]),
  poisonFile: 'tweak/buffs/buffs_test.sval'
}

describe('translating a HW2 skill file for AE', () => {
  const out = parseSval(translateSkill(SKILL, CTX).text)

  it('makes its text literal and drops what AE does not read', () => {
    expect(text(out, 'name')).toBe('Test Bolt')
    expect(text(out, 'description')).toBe('Hits hard.')
    expect(get(out, 'type-name')).toBeUndefined()
    expect(get(out, 'description-params')).toBeUndefined()
    expect(plainText('%c-highlight%Frost Nova\\d hits')).toBe('Frost Nova hits')
  })

  it('drops stamina and its effects', () => {
    expect(get(get(out, 'skill'), 'stamina-cost')).toBeUndefined()
    const hit = get(get(get(out, 'skill'), 'actions'), 'hit')!
    expect(hit.children.map((d) => text(d, 'class'))).toEqual(['Damage'])
  })

  it("writes the twin table's numbers: weapon damage flat, at the base, each level and each talent level", () => {
    const binds = get(get(out, 'skill'), 'binds')!
    expect(text(binds, 'proj-damage')).toBe('15')
    expect(text(get(out, 'skill'), 'cooldown')).toBe('150')
    // a number the table doesn't name stays
    expect(text(binds, 'other')).toBe('3')
    // the off hand's constant: the table's total, in the off hand's element
    const dmg = get(get(get(out, 'skill'), 'actions'), 'hit')!.children[0]
    expect(text(dmg, 'class')).toBe('Damage')
    expect(text(dmg, 'physical')).toBe('60')
    expect(get(dmg, 'off-hand')).toBeUndefined()
    const talents = get(out, 'modifier-skills')!.children
    const big = talents.find((x) => text(x, 'id') === 'test_big')!
    expect(text(get(get(big, 'skill'), 'binds'), 'other')).toBe('9')
    expect(text(get(get(big, 'upgrades')!.children[0], 'binds'), 'other')).toBe('11')
  })

  it('folds or copies out its ranks to the levels the table sells, each level whole', () => {
    const at = (levels: number, values: number[]): string[] => {
      const r = parseSval(translateSkill(SKILL, { ...CTX, row: { twin: '', levels, skill: { 'proj-damage': values } } }).text)
      const rank = get(r, 'modifier-skills')!.children[0]
      const all = [get(rank, 'skill'), ...(get(rank, 'upgrades')?.children ?? [])]
      return all.map((l) => text(get(l, 'binds'), 'proj-damage') ?? '-')
    }
    expect(at(1, [15, 40])).toEqual(['40'])
    expect(at(3, [15, 20, 30, 40])).toEqual(['20', '30', '40'])
    // one value: the base alone, so the ranks don't carry it
    expect(at(2, [15])).toEqual(['-', '-'])
  })

  it("sells a bought skill in its tier column at AE's talent prices, and its ranks as a talent a level up", () => {
    expect(text(out, 'starting-level')).toBe('0')
    expect([text(out, 'category'), text(out, 'cost'), text(out, 'lvl')]).toEqual(['off2', '1200', '1'])
    expect(get(out, 'upgrades')!.children).toEqual([])
    const talents = get(out, 'modifier-skills')!.children
    const rank = talents[0]
    expect(text(rank, 'id')).toBe('test_bolt_rank')
    expect(text(rank, 'name')).toBe('Test Bolt II')
    expect([text(rank, 'category'), text(rank, 'cost')]).toEqual(['off3', '2000'])
    expect(text(get(get(rank, 'skill'), 'binds'), 'proj-damage')).toBe('20')
    expect(text(get(get(rank, 'upgrades')!.children[0], 'binds'), 'proj-damage')).toBe('25')
    const later = get(rank, 'upgrades')!.children
    expect(later.map((u) => [text(u, 'name'), text(u, 'category'), text(u, 'cost'), text(u, 'lvl')])).toEqual([['Test Bolt III', 'off4', '3000', '2']])
  })

  it('keeps the first of talents that block each other, and drops those asked and those needing a dropped one', () => {
    const talents = get(out, 'modifier-skills')!.children
    expect(talents.map((t) => text(t, 'id'))).toEqual(['test_bolt_rank', 'test_big', 'test_armor'])
    const big = talents[1]
    expect([text(big, 'name'), text(big, 'category'), text(big, 'cost'), text(big, 'lvl')]).toEqual(['Big', 'off2', '1200', '1'])
    const up = get(big, 'upgrades')!.children[0]
    expect([text(up, 'name'), text(up, 'category'), text(up, 'cost'), text(up, 'lvl')]).toEqual(['Big II', 'off3', '2000', '2'])
    const notes = translateSkill(SKILL, CTX).notes
    expect(notes).toContain('talent test_small left out: it excludes test_big, kept first')
    expect(notes).toContain('talent test_needs_small left out: it needs test_small')
  })

  it('drops attributes, elemental resistance and its penetration, and what is left with nothing', () => {
    const talents = get(out, 'modifier-skills')!.children
    const notes = translateSkill(SKILL, CTX).notes
    expect(talents.some((t) => text(t, 'id') === 'test_strength')).toBe(false)
    expect(notes).toContain('talent test_strength left out: it only raised attributes, resistances or stamina, which AE has no use for')
    expect(talents.some((t) => text(t, 'id') === 'test_ward')).toBe(false)
    expect(notes).toContain('talent test_ward left out: it only raised attributes, resistances or stamina, which AE has no use for')
    // a stack injection left carrying nothing, and a cost traded for stamina (not made free)
    for (const id of ['test_flow', 'test_trade']) {
      expect(talents.some((t) => text(t, 'id') === id), id).toBe(false)
      expect(notes).toContain(`talent ${id} left out: it only raised attributes, resistances or stamina, which AE has no use for`)
    }
    // armor stays; its resistances and the conversion from dexterity go; a conversion AE has stays
    const armor = talents.find((t) => text(t, 'id') === 'test_armor')!
    const mods = get(get(armor, 'skill'), 'modifiers')!.children[0].children
    expect(mods.map((m) => text(m, 'class'))).toEqual(['Modifiers::ArmorAdd', 'Modifiers::ConvertStat'])
    expect(mods[0].children.map((c) => c.name)).toEqual(['class', 'armor'])
    expect(text(mods[1], 'from')).toBe('health')
  })

  it("sells at its shop row's prices, its talents in the column it's bought in", () => {
    const shop = { buy: { category: 'def2', cost: 1000 }, levels: [{ category: 'def3', cost: 2100 }, { category: 'def4', cost: 3100 }] }
    const r = parseSval(translateSkill(SKILL, { ...CTX, shop }).text)
    expect([text(r, 'category'), text(r, 'cost'), text(r, 'lvl')]).toEqual(['def2', '1000', '1'])
    const [rank, big] = get(r, 'modifier-skills')!.children
    expect([text(rank, 'category'), text(rank, 'cost')]).toEqual(['def3', '2100'])
    expect(get(rank, 'upgrades')!.children.map((u) => [text(u, 'category'), text(u, 'cost')])).toEqual([['def4', '3100']])
    expect([text(big, 'category'), text(big, 'cost')]).toEqual(['def2', '1200'])
  })

  it('writes the hover text the selection screen shows, after its name', () => {
    const r = parseSval(translateSkill(SKILL, { ...CTX, blurb: 'A bolt: 15 damage.' }).text)
    expect([text(r, 'alt-name'), text(r, 'alt-description')]).toEqual(['Test Bolt', 'A bolt: 15 damage.'])
    expect(r.children.map((c) => c.name).slice(0, 3)).toEqual(['name', 'alt-name', 'alt-description'])
    expect(get(out, 'alt-name')).toBeUndefined()
  })

  it('owns a starting skill, with no price on it', () => {
    const owned = parseSval(translateSkill(SKILL, { ...CTX, owned: true }).text)
    expect(text(owned, 'starting-level')).toBe('1')
    expect(get(owned, 'category')).toBeUndefined()
  })

  it('writes the same text every time', () => {
    expect(translateSkill(SKILL, CTX).text).toBe(translateSkill(SKILL, CTX).text)
  })
})

const UNIT = `<unit netsync="none">
  <behavior class="NewProjectile">
    <dict name="hit-effect">
      <string name="class">Explode</string>
      <array name="effects">
        <dict>
          <string name="class">PlayerDamage</string>
          <bool name="off-hand">false</bool>
          <string name="mul-bind">proj-damage</string>
        </dict>
      </array>
    </dict>
    <array name="modifiers">
      <dict>
        <string name="class">Projectile::PlayerWizardVisual</string>
        <string name="fire-hit-bind">proj-fire-hit-fx</string>
        <string name="ice-hit-bind">proj-ice-hit-fx</string>
      </dict>
    </array>
  </behavior>
  <scenes default="fire">
    <scene name="fire"></scene>
    <scene name="ice"></scene>
  </scenes>
</unit>`

describe('translating a unit a HW2 skill fires', () => {
  const ctx = (main: Array<{ element: 'ice' | 'physical' | 'poison'; share: number }>, constants: Record<string, number> = {}) => ({
    elements: { main, off: [] },
    constants,
    applied: new Set<string>(),
    poisonFile: 'tweak/buffs/buffs_test.sval'
  })

  it('deals the main hand flat, in the build element, with its hit effect and scene', () => {
    const r = translateUnit('u.unit', UNIT, ctx([{ element: 'ice', share: 1 }]))
    expect(r.changed).toBe(true)
    expect([...r.weaponBinds]).toEqual([['proj-damage', 'main']])
    expect(r.text).toContain('<string name="ice-bind">proj-damage</string>')
    expect(r.text).not.toContain('PlayerDamage')
    expect(r.text).not.toContain('PlayerWizardVisual')
    expect(r.text).toContain('<string name="fx-bind">proj-ice-hit-fx</string>')
    expect(r.text).toContain('<scenes default="ice">')
  })

  it('splits a two-element weapon into a bind per element', () => {
    const r = translateUnit('u.unit', UNIT, ctx([{ element: 'physical', share: 0.5 }, { element: 'poison', share: 0.5 }]))
    expect(r.text).toContain('<string name="physical-bind">proj-damage</string>')
    // the poison half poisons, as AE's poison buff (poison.ts)
    expect(r.text).not.toContain('name="poison-bind"')
    expect(r.text).toContain('<string name="buff-bind">proj-damage__poison__poison_buff</string>')
    expect([...r.poisons.binds]).toEqual(['proj-damage__poison'])
    // the skill's bind: the table's total, split by the shares
    const skill = '<dict><string name="id">dagger</string><dict name="skill"><dict name="binds"><float name="proj-damage">1.2</float></dict></dict></dict>'
    const t = translateSkill(skill, { ...CTX, owned: true, stem: 'dagger', row: { twin: '', skill: { 'proj-damage': [9] } }, unitWeaponBinds: r.weaponBinds, unitPoisonBinds: r.poisons.binds, elements: { main: [{ element: 'physical', share: 0.5 }, { element: 'poison', share: 0.5 }], off: [] } })
    const binds = get(get(parseSval(t.text), 'skill'), 'binds')
    expect([text(binds, 'proj-damage'), text(binds, 'proj-damage__poison')]).toEqual(['5', '4'])
    // 4 poison a second, from the class's buffs file
    expect(text(binds, 'proj-damage__poison__poison_buff')).toBe('tweak/buffs/buffs_test.sval:hw2_poison_4')
    expect([...t.poisons.amounts].sort()).toEqual([0, 4])
  })

  it("deals stat damage as AE's Damage of its type, at the table's numbers", () => {
    const wolf = [
      '<unit><behavior class="NewProjectile"><array name="hit-effects">',
      '<dict>',
      '<string name="class">StatBasedDamage</string>',
      '<string name="type">ice</string>',
      '<string name="stat">int</string>',
      '<string name="amount-bind">int-dmg</string>',
      '<bool name="melee">false</bool>',
      '</dict>',
      '<dict>',
      '<string name="class">StatBasedDamage</string>',
      '<string name="type">physical</string>',
      '<string name="stat">lvl</string>',
      '<float name="amount">2</float>',
      '</dict>',
      '<dict>',
      '<string name="class">StatBasedDamage</string>',
      '<string name="stat">armor</string>',
      '<float name="amount">1</float>',
      '</dict>',
      '</array></behavior></unit>'
    ].join('\n')
    const c = ctx([], { 'w.unit#StatBasedDamage.amount': 0, 'w.unit#StatBasedDamage.amount#2': 5 })
    const r = translateUnit('w.unit', wolf, c)
    expect(r.changed).toBe(true)
    expect(r.text).toContain('<string name="ice-bind">int-dmg</string>')
    expect(r.text).toContain('<int name="physical">0</int>')
    expect(r.text).toContain('<int name="physical">5</int>')
    expect(r.text).not.toContain('StatBasedDamage')
    expect([...c.applied].sort()).toEqual(['w.unit#StatBasedDamage.amount', 'w.unit#StatBasedDamage.amount#2'])
    // the skill's bind is the table's flat number
    const skill = '<dict><string name="id">wolves</string><dict name="skill"><dict name="binds"><float name="int-dmg">0.5</float></dict></dict></dict>'
    const out = parseSval(translateSkill(skill, { ...CTX, owned: true, stem: 'wolves', row: { twin: '', skill: { 'int-dmg': [6] } } }).text)
    expect(text(get(get(out, 'skill'), 'binds'), 'int-dmg')).toBe('6')
  })

  it('sets the macros an including unit sets', () => {
    const unit = '%replace DAMAGE 35\n%include "players/rogue/units/cloud.inc"'
    const c = ctx([], { 'cloud_2.unit#DAMAGE': 11 })
    expect(translateUnit('cloud_2.unit', unit, c)).toMatchObject({ text: '%replace DAMAGE 11\n%include "players/rogue/units/cloud.inc"', changed: true })
  })

  it('leaves a unit with neither alone', () => {
    const plain = '<unit><behavior class="NewProjectile"></behavior></unit>'
    expect(translateUnit('p.unit', plain, ctx([]))).toMatchObject({ text: plain, changed: false })
  })
})

describe("a skill's summons with their numbers written in", () => {
  const units: Record<string, string> = {
    'players/ranger/units/wolf.unit': '%define DEFAULT\n%include "players/ranger/units/wolf.inc"',
    'players/ranger/units/wolf.inc':
      '<unit>\n<behavior class="PlayerOwnedStateActor">\n<string name="hp-bind">wolf-hp</string>\n<string name="buff-bind">wolf-buff</string>\n<string name="chance-bind">bleed</string>\n</behavior>\n</unit>',
    'players/ranger/units/image.unit': '<unit><behavior class="PlayerOwnedActor"><string name="ttl-bind">image-ttl</string></behavior></unit>'
  }
  const ctx = { base: 'ranger', variant: 'beast', read: (p: string) => units[p] ?? null }
  const SKILL = `<dict>
  <string name="id">wolf</string>
  <dict name="skill">
    <dict name="binds">
      <string name="wolf-unit">players/ranger/units/wolf.unit</string>
      <int name="wolf-hp">300</int>
      <string name="wolf-buff">tweak/buffs/b.sval:x</string>
    </dict>
    <dict name="actions"><array name="spawn">
      <dict><string name="class">SpawnUnit</string><string name="unit-bind">wolf-unit</string></dict>
    </array></dict>
  </dict>
  <array name="modifier-skills">
    <dict>
      <string name="id">wolf_rank</string>
      <dict name="skill"><dict name="binds"><int name="wolf-hp">500</int></dict></dict>
      <array name="upgrades">
        <dict><dict name="binds"><int name="wolf-hp">700</int></dict></dict>
      </array>
    </dict>
    <dict>
      <string name="id">wolf_bleed</string>
      <dict name="skill"><dict name="binds"><float name="bleed">0.25</float></dict></dict>
    </dict>
    <dict>
      <string name="id">wolf_images</string>
      <dict name="skill">
        <dict name="binds"><int name="image-ttl">4000</int></dict>
        <array name="modifiers"><array>
          <dict><string name="class">Modifiers::ModifySummons</string><string name="unit">players/ranger/units/wolf.unit</string><int name="add-max-num">1</int></dict>
          <dict><string name="class">Modifiers::SkillTriggerEffect</string><array name="effects">
            <dict><string name="class">SpawnUnit</string><string name="unit">players/ranger/units/image.unit</string></dict>
          </array></dict>
        </array></array>
      </dict>
    </dict>
  </array>
</dict>`
  const r = bakeSummons(SKILL, ctx)
  const out = parseSval(r.text)
  const talents = get(out, 'modifier-skills')!.children
  const bindAt = (level: SvalNode | undefined, name: string): string | undefined => text(get(level, 'binds'), name)

  it('copies the summon (and its include) once per rank, the numbers written in', () => {
    expect(bindAt(get(out, 'skill'), 'wolf-unit')).toBe('players/ranger/units/wolf__beast_b.unit')
    expect(bindAt(get(talents[0], 'skill'), 'wolf-unit')).toBe('players/ranger/units/wolf__beast_r1.unit')
    expect(bindAt(get(talents[0], 'upgrades')!.children[0], 'wolf-unit')).toBe('players/ranger/units/wolf__beast_r2.unit')
    expect(r.files.get('players/ranger/units/wolf__beast_b.unit')).toBe('%define DEFAULT\n%include "players/ranger/units/wolf__beast_b.inc"')
    const inc = (tag: string): string => r.files.get(`players/ranger/units/wolf__beast_${tag}.inc`)!
    expect(inc('b')).toContain('<int name="hp">300</int>')
    expect(inc('r1')).toContain('<int name="hp">500</int>')
    expect(inc('r2')).toContain('<int name="hp">700</int>')
    // a buff path is written in too; a bind the skill never sets stays a bind
    expect(inc('b')).toContain('<string name="buff">tweak/buffs/b.sval:x</string>')
    expect(inc('b')).toContain('<string name="chance-bind">bleed</string>')
  })

  it("leaves the ranks' summon to the ranks, and copies a literal summon in a talent with that talent's numbers", () => {
    // the bleed talent sets a number the wolf reads, but the ranks point the wolf
    expect(bindAt(get(talents[1], 'skill'), 'wolf-unit')).toBeUndefined()
    const effect = get(get(talents[2], 'skill'), 'modifiers')!.children[0].children.find((m) => text(m, 'class') === 'Modifiers::SkillTriggerEffect')
    const spawn = get(effect, 'effects')!.children[0]
    expect(text(spawn, 'unit')).toBe('players/ranger/units/image__beast_l1.unit')
    expect(r.files.get('players/ranger/units/image__beast_l1.unit')).toContain('<int name="ttl">4000</int>')
  })

  it('names every copy where a ModifySummons named the summon', () => {
    const mods = get(get(talents[2], 'skill'), 'modifiers')!.children[0].children
    const named = mods.filter((m) => text(m, 'class') === 'Modifiers::ModifySummons').map((m) => text(m, 'unit'))
    const ranks = ['b', 'r1', 'r2'].map((t) => `players/ranger/units/wolf__beast_${t}.unit`)
    const bled = ['r0', 'r1', 'r2'].map((t) => `players/ranger/units/wolf__beast_${t}_wolf_bleed_1.unit`)
    expect(named).toEqual([...ranks, ...bled])
  })

  it('mutates the summon under every rank for the one talent that sets its numbers, as Serious Sam’s cannonball', () => {
    expect([...r.mutated]).toEqual([['wolf_bleed', ['wolf-unit__wolf_bleed_1']]])
    expect(r.lost).toEqual([])
    // each rank names the copy with its numbers and the talent's
    expect(bindAt(get(out, 'skill'), 'wolf-unit__wolf_bleed_1')).toBe('players/ranger/units/wolf__beast_r0_wolf_bleed_1.unit')
    expect(bindAt(get(talents[0], 'upgrades')!.children[0], 'wolf-unit__wolf_bleed_1')).toBe('players/ranger/units/wolf__beast_r2_wolf_bleed_1.unit')
    const r2 = r.files.get('players/ranger/units/wolf__beast_r2_wolf_bleed_1.inc')!
    expect(r2).toContain('<int name="hp">700</int>')
    expect(r2).toContain('<float name="chance">0.25</float>')
    // the talent spawns through it: the skill's actions, the bind renamed
    const spawn = writeSvalNode(get(get(talents[1], 'skill'), 'actions')!)
    expect(spawn).toContain('<string name="unit-bind">wolf-unit__wolf_bleed_1</string>')
    expect(bindAt(get(talents[1], 'skill'), 'wolf-unit')).toBeUndefined()
  })

  it('runs the unit translation again over a copy, once its binds are written in', () => {
    // the table's 8 is in already (the first pass); the copy's stat damage becomes AE's Damage
    const fiend = {
      'players/ranger/units/fiend.unit':
        '<unit><behavior class="PlayerOwnedActor"><dict><string name="class">StatBasedDamage</string><string name="type">physical</string><string name="stat-bind">dmg-stat</string><float name="amount">8</float></dict></behavior></unit>'
    } as Record<string, string>
    const skill =
      '<dict><string name="id">f</string><dict name="skill"><dict name="binds"><string name="u">players/ranger/units/fiend.unit</string><string name="dmg-stat">str</string></dict></dict></dict>'
    const done = bakeSummons(skill, {
      base: 'ranger',
      variant: 'x',
      read: (p) => fiend[p] ?? null,
      finish: (t) => translateUnit('', t, { elements: { main: [], off: [] }, constants: {}, applied: new Set(), poisonFile: 'tweak/buffs/buffs_test.sval' }).text
    })
    expect(done.files.get('players/ranger/units/fiend__x_b.unit')).toContain('<int name="physical">8</int>')
  })

  it('leaves a skill with no summon as it is', () => {
    const plain = '<dict><string name="id">x</string><dict name="skill"><dict name="binds"><int name="a">1</int></dict></dict></dict>'
    expect(bakeSummons(plain, ctx)).toMatchObject({ text: plain, notes: [] })
  })
})

describe("holding a stack's timer past a cast point", () => {
  const stacks = `<array>
  <dict><string name="id">a</string><dict name="timer"><int name="time">50</int></dict></dict>
  <dict><string name="id">a_cd</string><dict name="timer"><int name="time">100</int></dict></dict>
  <dict><string name="id">b</string><dict name="timer"><int name="time">900</int></dict></dict>
</array>`
  it("raises only that stack's timer, and never lowers it", () => {
    const out = holdPastCast(stacks, 'a_cd', 430)!
    expect(out).toBe(stacks.replace('<int name="time">100</int>', '<int name="time">430</int>'))
    expect(holdPastCast(stacks, 'b', 430)).toBe(stacks)
    expect(holdPastCast(stacks, 'none', 430)).toBeNull()
  })
})

describe("HW2's actor-tag conditions AE can't meet", () => {
  it("lifts an effect gate's enemy test to only-actors, and reads wolf_coordinated as the buff tag it is", () => {
    const gate = parseSval('<dict><array name="effects"><dict><bool name="cond-target-self">false</bool><array name="conditional"><s>tag</s><s>has</s><a><s>enemy</s></a></array></dict></array></dict>')
    fixActorTags(gate)
    expect(writeSvalNode(gate)).not.toContain('conditional')
    expect(writeSvalNode(gate)).toContain('<bool name="only-actors">true</bool>')
    const rank = parseSval('<dict><array name="conditional"><s>hp</s><s>lt</s><f>0.5</f><s>tag</s><s>has</s><a><s>wolf_coordinated</s></a></array><string name="class">Modifiers::Damage</string></dict>')
    fixActorTags(rank)
    expect(writeSvalNode(rank)).toMatch(/<s>hp<\/s>\s*<s>lt<\/s>\s*<f>0.5<\/f>\s*<s>buff<\/s>\s*<s>has tag<\/s>\s*<s>wolf_coordinated<\/s>/)
    expect(writeSvalNode(rank)).not.toContain('only-actors')
  })
})

describe("the shop's number lines (numbers.ts)", () => {
  const lang = new Map([
    ['skills.desc.params.cooldown', 'Cooldown:'],
    ['skills.desc.params.damage', 'Damage:'],
    ['skills.desc.params.damage.mainhand', 'Mainhand Damage:'],
    ['skills.desc.params.chance', 'Chance:'],
    ['skills.desc.params.stamina_cost', 'Stamina Cost:'],
    ['skills.desc.params.damage.lvl', 'Damage per Level:']
  ])
  const lv = (o: Record<string, number>): Map<string, number> => new Map(Object.entries(o))
  const line = (key: string, label: string, ...values: string[]): ParamLine => ({ key, label, values })
  const texts = (out: ReturnType<typeof numberLines>): string[][] => out.map((l) => l.map((x) => x.text))

  it('reads both of HW2’s forms, a status effect by name and a label its English file lacks', () => {
    const d = parseSval(`<dict><array name="description-params">
      <array><s>cooldown</s><b>t</b><s>.skills.desc.params.cooldown</s><s>2s</s></array>
      <array><s>fx</s><s>.skills.desc.params.chance</s><s>.status_effect.freeze_minor</s><s>.status_effect.armor_break_greater</s></array>
      <array><s>max-summoned</s><s>.skills.desc.params.fiend.max</s><s>10</s></array>
    </array></dict>`)
    const named = parseSval(`<dict><dict name="description-params"><array name="size"><s>.skills.desc.params.damage</s><s>+50%</s></array></dict></dict>`)
    expect(paramLines(d, lang)).toEqual([
      { key: 'cooldown', label: 'Cooldown', values: ['2s'] },
      { key: 'fx', label: 'Chance', values: ['Minor Freeze', 'Greater Armor Break'] },
      { key: 'max-summoned', label: 'Max Fiends', values: ['10'] }
    ])
    expect(paramLines(named, lang)).toEqual([{ key: 'size', label: 'Damage', values: ['+50%'] }])
  })

  it('prints the setting a line shows in AE’s number, the way HW2 wrote it', () => {
    const hw2 = [lv({ cooldown: 25000, 'move-speed-mul': 0.25, chance: 0.25, 'meteor-dmg': 200 }), lv({ cooldown: 25000, 'move-speed-mul': 0.25, chance: 0.5, 'meteor-dmg': 250 })]
    const ae = [lv({ cooldown: 1000, 'move-speed-mul': 0.25, chance: 0.25, 'meteor-dmg': 180 }), lv({ cooldown: 1000, 'move-speed-mul': 0.25, chance: 0.5, 'meteor-dmg': 240 })]
    const out = numberLines(
      [line('cd', 'Cooldown', '25s'), line('c', 'Chance', '25%', '50%'), line('damage', 'Damage', '400', '500')],
      hw2,
      ae
    )
    // 25 s is the cooldown, not the 0.25 move speed read as a percentage; Meteor's bind is dealt twice (physical and fire)
    expect(texts(out)).toEqual([
      ['Cooldown: 1s.', 'Chance: 25%.', 'Damage: 360.'],
      ['Cooldown: 1s.', 'Chance: 50%.', 'Damage: 480.']
    ])
    expect(out[0].map((l) => l.source)).toEqual(['ae', 'hw2 kept', 'ae'])
  })

  it('sums a damage split by element, prints a weapon multiple as flat damage, and drops stamina and per-level lines', () => {
    const hw2 = [lv({ 'dagger-dmg': 1, stam: 10, 'dmg-lvl': 3 })]
    const ae = [lv({ 'dagger-dmg': 5, 'dagger-dmg__poison': 4, 'dmg-lvl': 0 })]
    const out = numberLines([line('damage', 'Mainhand Damage', '100%'), line('stamina-cost', 'Stamina Cost', '10'), line('lvl', 'Damage per Level', '1')], hw2, ae)
    expect(texts(out)).toEqual([['Damage: 9.']])
  })

  it('prints a talent’s own cooldown whole, and a hand-set line over the rest', () => {
    const hw2 = [lv({ cooldown: 6000 })]
    const out = numberLines([line('cooldown', 'Cooldown', '+3s'), line('damage', 'Mainhand Damage', '50%')], hw2, [lv({ cooldown: 6000 })], { damage: ['8'] })
    expect(texts(out)).toEqual([['Cooldown: 6s.', 'Damage: 8.']])
    expect(numberLines([line('damage', 'Damage', '5')], hw2, hw2, { damage: null })).toEqual([[]])
  })

  it('puts a level’s lines after its description', () => {
    expect(withNumbers('Hits hard', ['Damage: 8.'])).toBe('Hits hard. Damage: 8.')
    expect(withNumbers('Hits hard.', [])).toBe('Hits hard.')
  })
})

describe('the HW2 builds', () => {
  it('give every class four builds, each opening with its dash, every active in one', () => {
    for (const base of Object.keys(HW2_CLASS_BASES) as Hw2ClassId[]) {
      const vs = hw2VariantsOf(base)
      expect(vs).toHaveLength(4)
      for (const v of vs) expect(v.actives[0]).toBe(HW2_DASHES[base])
    }
    const ids = HW2_VARIANTS.map(hw2VariantClassId)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('price every skill of every build, its ranks in as many levels as the twin table sells', () => {
    for (const v of HW2_VARIANTS) {
      for (const [i, stem] of [v.attack, ...v.actives, ...v.passives].entries()) {
        const where = `${hw2VariantClassId(v)} ${stem}`
        const shop = skillShop(v.base, stem, v.id)
        expect(shop, where).toBeDefined()
        // the attack and the dash are owned; Skills 2–3 and the passives are bought
        if (i >= 2 && !(v.owned ?? []).includes(stem)) expect(shop!.buy, where).toBeDefined()
        for (const p of [...(shop!.buy === undefined ? [] : [shop!.buy]), ...shop!.levels]) {
          expect(p.category, where).toMatch(/^(off|def)[1-5]$/)
          expect(p.cost, where).toBeGreaterThan(0)
        }
        // a row that prices its ranks prices each level the table sells (unset, HW2's count: the built mods check those)
        const levels = skillBalance(v.base, stem, v.id)?.levels
        if (levels !== undefined && shop!.levels.length > 0) expect(shop!.levels.length, where).toBe(levels)
      }
    }
  })

  it('give every build a line on the selection screen, and each of its six skills a hover line', () => {
    for (const v of HW2_VARIANTS) {
      expect(HW2_BUILD_DESCS[hw2VariantClassId(v)], v.id).toMatch(/\S/)
      for (const stem of [v.attack, ...v.actives, ...v.passives]) expect(HW2_SKILL_BLURBS[v.base][stem], stem).toMatch(/\S/)
    }
  })
})

const HAS_BOTH = HAS_HW2 && HAS_AE

describe.skipIf(!HAS_BOTH)('the HW2 class mods, built from the installs', () => {
  // vitest runs a skipped suite's body to collect its tests: without both installs, read and build nothing
  const hw2 = hw2Sources(HW2_ROOT)!
  const stock = stockSource(AE_ROOT)!
  const dec = new TextDecoder()
  const sources: Hw2ClassSources = {
    read: (p) => {
      const f = hw2.primary.read(p)
      return f === null ? null : dec.decode(f.data)
    },
    lang: HAS_BOTH ? parseLang(readFileSync(join(HW2_ROOT, 'res', 'language', 'english', 'skills.lang'), 'utf8')) : new Map(),
    aeClasses: HAS_BOTH ? stock.read('players/classes.sval') ?? '' : '',
    aeColors: HAS_BOTH ? stock.read('players/colors.sval') ?? '' : '',
    aeRead: (p: string) => stock.read(p),
  }
  const bases = Object.keys(HW2_CLASS_BASES) as Hw2ClassId[]
  const builds = new Map(HAS_BOTH ? bases.map((b) => [b, buildHw2ClassMod(b, sources)]) : [])

  it('translate every skill: no stamina, no weapon damage, a price on everything sold', () => {
    for (const [base, b] of builds) {
      // a stacks file is HW2's own with only a timer held (SPENT_AFTER_CAST), carried as before
      const heldOnly = new Set((SPENT_AFTER_CAST[base] ?? []).map((s) => s.file))
      for (const [path, t] of b.overlay) {
        if (heldOnly.has(path)) continue
        expect(t, path).not.toMatch(/name="(?:charge-)?stamina-/)
        expect(t, path).not.toContain('PlayerDamage')
        if (!path.endsWith('.sval')) continue
        const root = parseSval(t)
        for (const talent of get(root, 'modifier-skills')?.children ?? []) {
          const where = `${base} ${path} ${text(talent, 'id')}`
          expect([text(talent, 'category'), text(talent, 'cost'), text(talent, 'lvl')].every((x) => x !== undefined), where).toBe(true)
          for (const u of get(talent, 'upgrades')?.children ?? []) {
            expect([text(u, 'name'), text(u, 'category'), text(u, 'cost'), text(u, 'lvl')].every((x) => x !== undefined), where).toBe(true)
          }
        }
        if (text(root, 'starting-level') === '0') expect(text(root, 'category'), path).toBeDefined()
      }
    }
  })

  it('sell only in the columns AE has, off1–5 and def1–5', () => {
    const cats: string[] = []
    const visit = (n: SvalNode): void => {
      if (n.name === 'category') cats.push(n.text.trim())
      n.children.forEach(visit)
    }
    for (const b of builds.values()) for (const [path, t] of b.overlay) if (path.endsWith('.sval') && path.includes('/skills/')) visit(parseSval(t))
    expect(cats.length).toBeGreaterThan(0)
    expect(cats.filter((c) => !/^(off|def)[1-5]$/.test(c))).toEqual([])
  })

  it("sell a skill's ranks at its shop row's prices, else on AE's curve above the skill", () => {
    for (const v of HW2_VARIANTS) {
      const b = builds.get(v.base)!
      for (const stem of [v.attack, ...v.actives, ...v.passives]) {
        const root = parseSval(b.overlay.get(variantSkillPath(v, stem))!)
        const rank = get(root, 'modifier-skills')?.children.find((t) => text(t, 'id')?.endsWith('_rank'))
        const levels = rank === undefined ? [] : [rank, ...(get(rank, 'upgrades')?.children ?? [])]
        const sold = levels.map((l) => `${text(l, 'category')} ${text(l, 'cost')}`)
        const shop = skillShop(v.base, stem, v.id)!
        const where = `${hw2VariantClassId(v)} ${stem}`
        if (shop.levels.length > 0) expect(sold, where).toEqual(shop.levels.map((p) => `${p.category} ${p.cost}`))
        else if (shop.buy !== undefined && levels.length > 0) {
          // unpriced ranks (a passive's, a buff's): AE's talent curve from a column level above the skill
          const from = Number(shop.buy.category.slice(3)) + 1
          const col = shop.buy.category.slice(0, 3)
          const curve = levels.map((_, k) => Math.min(from + k, 5))
          expect(sold, where).toEqual(curve.map((l) => `${col}${l} ${[500, 1200, 2000, 3000, 4000][l - 1]}`))
        }
      }
    }
  })

  it('show each build its line and each of its first six skills its HW2 name and hover line', () => {
    for (const [base, b] of builds) {
      const classes = parseSval(b.files[0].text.replace(/<loader[^>]*>[^<]*<\/loader>/, ''))
      for (const v of hw2VariantsOf(base)) {
        const dict = classes.children.find((d) => text(d, 'id') === hw2VariantClassId(v))!
        expect(text(dict, 'desc'), v.id).toBe(HW2_BUILD_DESCS[hw2VariantClassId(v)])
        const six = get(dict, 'skills')!.children.slice(0, 6).map((c) => c.text.trim().slice('hw2/'.length))
        for (const p of six) {
          const root = parseSval(b.overlay.get(p)!)
          expect(text(root, 'alt-name'), p).toBe(text(root, 'name'))
          expect(text(root, 'alt-description'), p).toMatch(/\S/)
        }
      }
    }
  })

  it("list each build's skills, then AE's twin's misc and shared ones", () => {
    for (const [base, b] of builds) {
      const classes = parseSval(b.files[0].text.replace(/<loader[^>]*>[^<]*<\/loader>/, ''))
      expect(classes.children.map((d) => text(d, 'id'))).toEqual(hw2VariantsOf(base).map(hw2VariantClassId))
      for (const v of hw2VariantsOf(base)) {
        const dict = classes.children.find((d) => text(d, 'id') === hw2VariantClassId(v))!
        const skills = get(dict, 'skills')!.children.map((c) => c.text.trim())
        // its own skills, then any it owns past its passives (the warlock's orb)
        const own = [v.attack, ...v.actives, ...v.passives, ...(v.extra ?? [])]
        expect(skills.slice(0, own.length)).toEqual(own.map((s) => `hw2/${variantSkillPath(v, s)}`))
        for (const s of own.slice(6)) expect(b.overlay.has(variantSkillPath(v, s)), s).toBe(true)
        const rest = skills.slice(own.length)
        expect(rest.length).toBeGreaterThan(0)
        // the twin's misc skills as the build's own copies, AE's shared ones as they are
        for (const s of rest) expect(s.startsWith('players/shared/') || s.startsWith(`hw2/players/${base}/skills/${v.id}/`), s).toBe(true)
        for (const s of rest.filter((x) => x.startsWith('hw2/'))) expect(b.files.some((f) => f.path === s), s).toBe(true)
      }
      expect(b.files.find((f) => f.path === `players/colors_hw2_${base}.sval`)!.text).toContain(`<string name="plr-class">${hw2VariantClassId(hw2VariantsOf(base)[0])}</string>`)
    }
  })

  it("free Summon Fiends of Soul Essence and its cooldown, and give every build its starting weapons' effects, stamina gone", () => {
    const warlock = builds.get('warlock')!
    // no build carries Orb of Souls
    expect([...warlock.overlay.keys()].some((p) => p.includes('war_orb_of_souls'))).toBe(false)
    const fiends = warlock.overlay.get(variantSkillPath(hw2VariantsOf('warlock').find((v) => v.id === 'demonologist')!, 'war_summon_fiends'))!
    expect(fiends).not.toContain('stacks_warlock.sval:orb')
    expect(fiends).not.toContain('stop-conditional')
    expect([...fiends.matchAll(/<int name="cooldown">(\d+)<\/int>/g)].map((m) => m[1])).toEqual(['0'])
    for (const v of hw2VariantsOf('warlock')) {
      // the orb item's Soul Essence: 8 at most (Soul Harvester and Soul Vortex still give it)
      const dash = warlock.overlay.get(variantSkillPath(v, 'war_dash'))!
      expect(dash).toContain('<string name="class">Modifiers::ModifyStack</string>')
      expect(dash).toContain('<int name="add-max">8</int>')
      expect(dash).not.toMatch(/stamina/)
    }
    // the paladin's HW2 shield isn't carried: its builds own AE's block instead
    for (const v of hw2VariantsOf('paladin')) {
      const dash = builds.get('paladin')!.overlay.get(variantSkillPath(v, 'pal_shield_charge'))!
      expect(dash).not.toContain('ShieldBlock')
      expect(dash).not.toMatch(/stamina/)
    }
    // a class whose starting weapons only deal damage gets nothing more
    expect(builds.get('wizard')!.overlay.get(variantSkillPath(hw2VariantsOf('wizard')[0], 'wiz_phase_shift'))).not.toContain('ModifyStack')
  })

  it('own AE’s block in every paladin build, right after its passives', () => {
    const b = builds.get('paladin')!
    const classes = parseSval(b.files[0].text.replace(/<loader[^>]*>[^<]*<\/loader>/, ''))
    for (const v of hw2VariantsOf('paladin')) {
      const dict = classes.children.find((d) => text(d, 'id') === hw2VariantClassId(v))!
      const skills = get(dict, 'skills')!.children.map((c) => c.text.trim())
      const block = `hw2/players/paladin/skills/${v.id}/pal_shield_${v.id}.sval`
      expect(skills[6]).toBe(block)
      const file = b.files.find((f) => f.path === block)!
      expect(file.text).toContain('Modifiers::BlockProjectile')
    }
  })

  it('carry nothing AE doesn’t support: attributes, elemental resistance or its penetration, stamina', () => {
    const ATTR = /^(str|dex|int)(-bind)?$/
    const RES = /^(fire|ice|lightning|poison)(-bind)?$/
    const PEN = /^(fire|ice|lightning|poison)-penetration(-bind)?$/
    const bad = (stat: string | undefined): boolean => /^(str|dex|int)$|resistance|stamina|%%/i.test(stat ?? '')
    const walkAll = (n: SvalNode, visit: (d: SvalNode) => void): void => {
      visit(n)
      for (const c of n.children) walkAll(c, visit)
    }
    for (const [base, b] of builds) {
      for (const [path, t] of b.overlay) {
        if (!path.endsWith('.sval')) continue
        walkAll(parseSval(t), (d) => {
          const cls = text(d, 'class')
          const keys = d.children.map((c) => c.name ?? '')
          const where = `${base} ${path} ${cls}`
          if (cls === 'Modifiers::StatAdd') expect(keys.filter((k) => ATTR.test(k)), where).toEqual([])
          if (cls === 'Modifiers::ArmorAdd') expect(keys.filter((k) => RES.test(k)), where).toEqual([])
          if (cls === 'Modifiers::ArmorPenetration') expect(keys.filter((k) => PEN.test(k)), where).toEqual([])
          if (cls === 'Modifiers::ConvertStat') expect(bad(text(d, 'from')) || bad(text(d, 'to')), where).toBe(false)
        })
      }
      // talents that only gave an attribute, a resistance or stamina
      for (const id of ['ran_barkskin_strength', 'rog_slice_and_dice_flow', 'wiz_haste_crit_stamina', 'war_claws_lifesteal', 'pal_shining_knight_faith', 'rog_evasion_dex', 'rog_poisoner_resistance', 'war_dark_pact_resistance']) {
        for (const [path, t] of b.overlay) expect(t.includes(`<string name="id">${id}</string>`), `${id} in ${path}`).toBe(false)
      }
      // no build carries a skill that does nothing by itself (the swaps took those out)
      // but the Saboteur's Poisoner, its bonus gone, is owned for Coated Blades (the user, 2026-12-11)
      expect(b.notes.filter((n) => n.includes('owned from the start') && !n.startsWith('hw2_rogue_saboteur rog_poisoner:')), base).toEqual([])
    }
    // Inner Flame's buff: its fire damage stays, its fire resistance goes
    const buffs = builds.get('paladin')!.overlay.get('tweak/buffs/buffs_paladin.sval')!
    expect(buffs).toContain('inner_flame_1')
    expect(buffs).not.toMatch(/resistance/i)
  })

  const hw2Read = (p: string): string | null => sources.read(p)

  it("name every number in the twin table: no HW2 flat number reaches AE unless it says why", () => {
    for (const v of HW2_VARIANTS) {
      for (const stem of [v.attack, ...v.actives, ...v.passives]) {
        for (const s of hw2SkillSites(v.base, stem, hw2Read)) {
          const where = `${v.base} ${stem} ${s.id}`
          expect(s.covered, where).toBeDefined()
          // AE classes have no weapon or attributes: those numbers can't be HW2's
          if (s.role === 'weapon' || s.role === 'stat') {
            const row = skillBalance(v.base, stem, v.id)
            const value = s.id.includes('#') ? HW2_BALANCE[v.base].constants[s.id] : (row?.skill?.[s.id] ?? Object.values(row?.talents ?? {}).find((t) => t[s.id] !== undefined)?.[s.id])
            expect(isKeep(value), where).toBe(false)
          }
        }
      }
    }
  })

  it("give each table row as many values as the skill sells levels", () => {
    for (const v of HW2_VARIANTS) {
      for (const stem of [v.attack, ...v.actives, ...v.passives]) {
        const row = skillBalance(v.base, stem, v.id)
        if (row === undefined) continue
        const root = parseSval(expandSvalMacros(hw2Read(`players/${v.base}/skills/${stem}.sval`)!))
        const ranks = (get(root, 'upgrades')?.children ?? []).filter((u) => u.tag === 'dict').length
        const levels = row.levels ?? ranks
        for (const [site, value] of Object.entries(row.skill ?? {})) {
          if (!isKeep(value)) expect([1, levels + 1], `${stem} ${site}`).toContain(value.length)
        }
        for (const [id, sites] of Object.entries(row.talents ?? {})) {
          const talent = get(root, 'modifier-skills')?.children.find((t) => text(t, 'id') === id)
          expect(talent, `${stem} ${id}`).toBeDefined()
          const count = 1 + (get(talent, 'upgrades')?.children.filter((u) => u.tag === 'dict').length ?? 0)
          for (const [site, value] of Object.entries(sites)) if (!isKeep(value)) expect([1, count], `${stem} ${id} ${site}`).toContain(value.length)
        }
      }
    }
  })

  it("write every constant of the table somewhere", () => {
    for (const [base, b] of builds) expect(b.notes.filter((n) => n.includes("twin table's constant")), base).toEqual([])
  })

  it("deal Arcane Bolt's AE numbers, Fireball's: 16, then 21/26/30/35/40", () => {
    const fire = hw2VariantsOf('wizard').find((v) => v.id === 'fire')!
    const bolt = parseSval(builds.get('wizard')!.overlay.get(variantSkillPath(fire, 'wiz_arcane_bolt'))!)
    expect(text(get(get(bolt, 'skill'), 'binds'), 'proj-damage')).toBe('16')
    const rank = get(bolt, 'modifier-skills')!.children.find((t) => text(t, 'id') === 'wiz_arcane_bolt_rank')!
    const levels = [get(rank, 'skill'), ...get(rank, 'upgrades')!.children]
    expect(levels.map((l) => text(get(l, 'binds'), 'proj-damage'))).toEqual(['21', '26', '30', '35', '40'])
  })

  it("give the wolf the table's health and bite at each level", () => {
    const beast = hw2VariantsOf('ranger').find((v) => v.id === 'beastmaster')!
    const b = builds.get('ranger')!
    const wolf = parseSval(b.overlay.get(variantSkillPath(beast, 'ran_summon_wolf'))!)
    const rank = get(wolf, 'modifier-skills')!.children.find((t) => text(t, 'id') === 'ran_wolf_rank')!
    const levels = [get(wolf, 'skill'), get(rank, 'skill'), ...get(rank, 'upgrades')!.children]
    expect(levels).toHaveLength(3)
    const units = levels.map((l) => [...b.overlay].find(([p]) => p === text(get(l, 'binds'), 'wolf-unit'))?.[1] ?? '')
    const incOf = (unit: string): string => b.overlay.get(/%include "([^"]+)"/.exec(unit)?.[1] ?? '') ?? unit
    expect(units.map((u) => /<int name="hp">(\d+)<\/int>/.exec(incOf(u))?.[1])).toEqual(['300', '500', '700'])
    expect(units.map((u) => /<\w+ name="physical">(\d+)<\/\w+>/.exec(incOf(u))?.[1])).toEqual(['15', '20', '25'])
  })

  it("take each build's body from its AE twin", () => {
    const twins: Record<Hw2ClassId, [string, string, string]> = {
      wizard: ['35', '75', '1.6'],
      paladin: ['75', '50', '0.9'],
      ranger: ['50', '50', '1'],
      rogue: ['40', '40', '1'],
      warlock: ['75', '75', '1.6']
    }
    for (const [base, b] of builds) {
      const classes = parseSval(b.files[0].text.replace(/<loader[^>]*>[^<]*<\/loader>/, ''))
      for (const d of classes.children) {
        expect([text(d, 'base-health'), text(d, 'base-mana'), String(Number(text(d, 'base-mana-regen')))], `${base} ${text(d, 'id')}`).toEqual(twins[base])
      }
    }
  })

  it('build the same files every time', () => {
    const again = buildHw2ClassMod('wizard', sources)
    expect([...again.overlay]).toEqual([...builds.get('wizard')!.overlay])
    expect(again.files).toEqual(builds.get('wizard')!.files)
  })

  it('copy with no error and nothing dangling (the wizard)', { timeout: 120_000 }, () => {
    const b = builds.get('wizard')!
    const plan = hw2CopyPlan(HW2_ROOT, AE_ROOT, b.roots, b.overlay)!
    expect(plan.errors).toEqual([])
    expect(danglingPaths(plan, AE_ROOT)).toEqual([])
    // the class file's own skill paths ship, copied or as the build's own files
    const shipped = new Set([...plan.files.map((f) => f.path), ...b.files.map((f) => f.path)])
    for (const m of b.files[0].text.matchAll(/<string>(hw2\/[^<]+)<\/string>/g)) expect(shipped.has(m[1]), m[1]).toBe(true)
    // the class's sheets ship compiled, to be dyed
    const sheets = plan.files.filter((f) => /^hw2\/players\/wizard\/[^/]+\.tif$/.test(f.path))
    expect(sheets.length).toBeGreaterThan(0)
    expect(sheets.every((f) => f.flag === 3)).toBe(true)
    // the Fire build's held Flux stack, a file only the build makes
    expect(plan.files.some((f) => f.path === 'hw2/tweak/buffs/stacks_wizard_locked.sval')).toBe(true)
    // AE's aim at a spot draws (Meteor): its effects at AE's path, their sheet carried
    for (const [aePath] of AE_TARGET_EFFECTS) {
      const aim = b.files.find((f) => f.path === aePath)
      expect(aim, aePath).toBeDefined()
      // what's in a comment (HW2's unused light) isn't read
      for (const m of aim!.text.replace(/<!--[\s\S]*?-->/g, '').matchAll(/texture="([^"]+)"/g)) expect(shipped.has(m[1]) || plan.files.some((f) => f.path === m[1]), m[1]).toBe(true)
    }
  })

  it("hold Phase Shift's mana discount until the spell's mana is taken, at its cast point", () => {
    const b = builds.get('wizard')!
    const held = b.overlay.get('tweak/buffs/stacks_wizard.sval')!
    const hw2Text = sources.read('tweak/buffs/stacks_wizard.sval')!
    const time = (t: string): number => Number(/phase_shift_spell_cd<\/string>[\s\S]*?<int name="time">(\d+)</.exec(t)![1])
    expect(time(hw2Text)).toBe(100)
    // Meteor takes its mana 330 ms in
    expect(time(held)).toBeGreaterThan(330)
    // nothing else in the file moves
    expect(held.replace(/<int name="time">\d+<\/int>/g, '')).toBe(hw2Text.replace(/<int name="time">\s*\d+\s*<\/int>/g, ''))
    expect(b.notes.filter((n) => n.includes('stacks_wizard'))).toEqual([])
  })

  it('block other skills from the start of a cast, as AE does, so a click cannot cancel it', () => {
    const late: string[] = []
    for (const b of builds.values()) {
      for (const [path, t] of b.overlay) {
        if (!path.endsWith('.sval') || !path.includes('/skills/')) continue
        for (const m of t.matchAll(/<ivec2 name="blocking">\s*(-?\d+)\s+(-?\d+)\s*<\/ivec2>/g)) if (Number(m[1]) > 0) late.push(`${path}: ${m[1]} ${m[2]}`)
      }
    }
    expect(late).toEqual([])
    const meteor = parseSval(builds.get('wizard')!.overlay.get(variantSkillPath(hw2VariantsOf('wizard')[0], 'wiz_meteor'))!)
    // HW2's 200 450: the cast point is 330
    expect(text(get(meteor, 'skill'), 'blocking')).toBe('0 450')
  })

  it("ship the aim AE draws for a position skill, which it doesn't ship itself", () => {
    // without it AE's PlayerTargetingHelper throws every frame and the player stays stuck aiming
    for (const b of builds.values()) {
      for (const [aePath, hw2Path] of AE_TARGET_EFFECTS) {
        const aim = b.files.find((f) => f.path === aePath)
        expect(aim, aePath).toBeDefined()
        expect(aim!.text, aePath).toContain('texture="hw2/effects/player/targeting.png"')
        expect(aim!.text, aePath).not.toContain('"./')
        expect(b.roots, hw2Path).toContain(`hw2/${hw2Path}`)
      }
    }
  })

  it('sell no talent AE gives nothing for, and test no monster kind AE lacks', () => {
    const sold: string[] = []
    const kinds = new Set<string>()
    const visit = (n: SvalNode): void => {
      if (n.name === 'id' && HW2_DEAD_TALENTS[n.text.trim()] !== undefined) sold.push(n.text.trim())
      if (n.name === 'conditional' || n.name === 'conditionals') {
        // `conditionals` holds a list of condition lists
        const flat = n.name === 'conditionals' ? n.children.flatMap((c) => c.children) : n.children
        flat.forEach((c, i) => {
          if (c.text.trim() === 'tag' && /^hasn?t?$/.test(flat[i + 1]?.text.trim() ?? '')) for (const t of flat[i + 2]?.children ?? []) kinds.add(t.text.trim())
        })
      }
      n.children.forEach(visit)
    }
    for (const b of builds.values()) for (const [path, t] of b.overlay) if (path.endsWith('.sval')) visit(parseSval(t))
    expect(sold).toEqual([])
    // the wolves Wolf Pack heals carry it themselves
    expect([...kinds]).toEqual(['ranger_wolf'])
  })

  it("let Slice and Dice stack, Soul Conduit pull and Coordinated Attack's later ranks pay", () => {
    const slicer = HW2_VARIANTS.find((v) => v.base === 'rogue' && v.passives.includes('rog_slice_and_dice'))!
    const slice = builds.get('rogue')!.overlay.get(variantSkillPath(slicer, 'rog_slice_and_dice'))!
    expect(slice).not.toContain('>enemy<')
    expect(slice).toContain('<bool name="only-actors">true</bool>')
    const conduit = builds.get('warlock')!.overlay.get('players/warlock/skills/actions.sval')!
    expect(conduit).not.toContain('>enemy<')
    expect(conduit).toContain('<bool name="only-actors">true</bool>')
    const beast = hw2VariantsOf('ranger').find((v) => v.id === 'beastmaster')!
    const wolf = builds.get('ranger')!.overlay.get(variantSkillPath(beast, 'ran_summon_wolf'))!
    expect(wolf).not.toContain('wolf_coordinated</s></a>')
    expect(wolf.match(/<s>buff<\/s>\s*<s>has tag<\/s>\s*<s>wolf_coordinated<\/s>/g)?.length).toBe(3)
  })

  it('hold the Fire build to fire: Flux locked, Arcanist for Incanter’s Cadence, no Comet', () => {
    const fire = hw2VariantsOf('wizard').find((v) => v.id === 'fire')!
    expect(fire.passives).toEqual(['wiz_arcanist', 'wiz_master_elementalist'])
    const b = builds.get('wizard')!
    const flux = b.overlay.get(variantSkillPath(fire, 'wiz_master_elementalist'))!
    const meteor = b.overlay.get(variantSkillPath(fire, 'wiz_meteor'))!
    expect(meteor).not.toContain('wiz_meteor_comet')
    // the cycle's start and the fire boost read the held stack; nothing lengthens a turn
    expect(flux).not.toContain('stacks_wizard.sval:master_elementalist_fire')
    expect(flux).toContain('stacks_wizard_locked.sval:master_elementalist_fire')
    expect(flux).not.toContain('Modifiers::ModifyStack')
    const root = parseSval(flux)
    expect(text(root, 'description')).toBe('Your fire damage is always 25% higher (50% at rank II).')
    const ascendancy = get(root, 'modifier-skills')!.children.find((t) => text(t, 'id') === 'wiz_master_elementalist_fire')!
    expect(get(ascendancy, 'upgrades')).toBeUndefined()
    expect(text(ascendancy, 'description')).toBe('Every 25 mana you spend also casts a Wall of Flames. Needs Wall of Flames learned.')
    // the held stack never runs out and never hands over to ice
    const held = b.overlay.get('tweak/buffs/stacks_wizard_locked.sval')!
    expect(held).toContain('<string name="id">master_elementalist_fire</string>')
    expect(held).not.toMatch(/name="timer"|lose-effects/)
  })

  it('hold every Elemental Flux to its build’s element, each Ascendancy one rank', () => {
    const b = builds.get('wizard')!
    const held = { fire: 'fire', frost: 'ice', storm: 'lightning', arcanist: 'fire' } as const
    for (const v of hw2VariantsOf('wizard')) {
      const el = held[v.id as keyof typeof held]
      const root = parseSval(b.overlay.get(variantSkillPath(v, 'wiz_master_elementalist'))!)
      const t = writeSvalNode(root)
      expect(t, v.id).toContain(`stacks_wizard_locked.sval:master_elementalist_${el}`)
      expect(t, v.id).not.toMatch(/stacks_wizard\.sval:master_elementalist_|Modifiers::ModifyStack/)
      expect(text(root, 'description'), v.id).toBe(`Your ${el} damage is always 25% higher (50% at rank II).`)
      const talents = get(root, 'modifier-skills')!.children
      const ascendancy = talents.find((x) => text(x, 'id') === `wiz_master_elementalist_${el}`)!
      expect(get(ascendancy, 'upgrades'), v.id).toBeUndefined()
      expect(talents.filter((x) => /^wiz_master_elementalist_(fire|ice|lightning)$/.test(text(x, 'id') ?? '')), v.id).toHaveLength(1)
    }
    const stacks = b.overlay.get('tweak/buffs/stacks_wizard_locked.sval')!
    for (const el of ['fire', 'ice', 'lightning']) expect(stacks).toContain(`<string name="id">master_elementalist_${el}</string>`)
    expect(stacks).not.toMatch(/name="timer"|lose-effects/)
  })

  it('give no build a passive that pays per spell cast or mana spent, or boosts an element it doesn’t deal', () => {
    const castPaid = ['wiz_time', 'wiz_incanters_flow', 'ran_growth', 'ran_forces_of_nature', 'pal_inner_flame', 'rog_arcane_trickster', 'war_malevolent']
    expect(HW2_VARIANTS.flatMap((v) => v.passives.filter((p) => castPaid.includes(p)).map((p) => `${v.id} ${p}`))).toEqual([])
    const passives = Object.fromEntries(HW2_VARIANTS.map((v) => [`${v.base}/${v.id}`, v.passives.join(' ')]))
    expect(passives).toMatchObject({
      'wizard/frost': 'wiz_master_elementalist wiz_arcanist',
      'wizard/arcanist': 'wiz_arcanist wiz_master_elementalist',
      'ranger/beastmaster': 'ran_hunter ran_barkskin',
      'ranger/wildwarden': 'ran_hunter ran_marksman',
      'paladin/zealot': 'pal_crusader pal_lawbringer',
      'rogue/bladedancer': 'rog_slice_and_dice rog_assassin',
      'warlock/shadow': 'war_dark_pact war_aura',
      'warlock/hexer': 'war_demonic_resolve war_dark_pact'
    })
    // talents for a skill the build lacks: Wind Slash (Sword Slash) in the bow-firing Wildwarden
    const wild = hw2VariantsOf('ranger').find((v) => v.id === 'wildwarden')!
    expect(builds.get('ranger')!.overlay.get(variantSkillPath(wild, 'ran_wind_weaver'))).not.toContain('ran_wind_weaver_slash')
  })

  it('show no HW2 text key in the shop', () => {
    const keys: string[] = []
    const visit = (path: string, n: SvalNode): void => {
      if (['name', 'description', 'alt-name', 'alt-description'].includes(n.name ?? '') && n.text.trim().startsWith('.')) keys.push(`${path}: ${n.text.trim()}`)
      n.children.forEach((c) => visit(path, c))
    }
    for (const b of builds.values()) for (const [path, t] of b.overlay) if (path.endsWith('.sval') && path.includes('/skills/')) visit(path, parseSval(t))
    expect(keys).toEqual([])
  })

  it('show each sold level’s numbers after its text, in AE’s terms', () => {
    const bad: string[] = []
    let shown = 0
    for (const v of HW2_VARIANTS) {
      const b = builds.get(v.base)!
      for (const stem of [v.attack, ...v.actives, ...v.passives]) {
        const root = parseSval(b.overlay.get(variantSkillPath(v, stem))!)
        const rootId = text(root, 'id') ?? ''
        const linesOf = (id: string): ShownLine[][] => b.numbers.get(`${hw2VariantClassId(v)} ${id}`) ?? []
        // each level's description ends with that level's lines: the skill's first, its rank talent's the rest
        const entries = [{ id: rootId, levels: [root], lines: linesOf(rootId).slice(0, 1) }]
        for (const t of get(root, 'modifier-skills')?.children ?? []) {
          const id = text(t, 'id') ?? ''
          const rank = id === `${rootId}_rank`
          entries.push({ id, levels: [t, ...(get(t, 'upgrades')?.children ?? [])], lines: rank ? linesOf(rootId).slice(1) : linesOf(id) })
        }
        for (const { id, levels, lines } of entries) {
          levels.forEach((l, k) => {
            const want = (lines[k] ?? []).map((x) => x.text).join(' ')
            if (want !== '' && !(text(l, 'description') ?? '').endsWith(want)) bad.push(`${hw2VariantClassId(v)} ${id} ${k + 1}: ${text(l, 'description')}`)
            if (want !== '') shown++
          })
          for (const x of lines.flat()) {
            if (/mainhand|offhand|weapon|stamina|per (strength|dexterity|intell?i?gence|level)|\.skills\.|\.status_effect|NaN|undefined/i.test(x.text)) bad.push(`${id}: ${x.text}`)
            // a damage or heal the table sets is never HW2's number
            if (x.source === 'hw2 text' && /^[\w ]*(damage|heal): \d/i.test(x.text) && !/%\.$/.test(x.text)) bad.push(`${id}: ${x.text} is HW2's`)
          }
        }
      }
    }
    expect(bad).toEqual([])
    expect(shown).toBeGreaterThan(300)
  })

  it('show the numbers the table sets: Meteor’s two elements, a split dagger, a talent’s whole cooldown, the hand-set ones', () => {
    const at = (build: string, id: string): string[][] =>
      builds
        .get(build.split('_')[1] as Hw2ClassId)!
        .numbers.get(`${build} ${id}`)!
        .map((l) => l.map((x) => x.text))
    expect(at('hw2_wizard_fire', 'wiz_meteor').map((l) => l[0])).toEqual(['Damage: 360.', 'Damage: 480.', 'Damage: 600.'])
    expect(at('hw2_wizard_fire', 'wiz_arcane_bolt')[0]).toEqual(['Damage: 16.', 'Cooldown: 0.15s.'])
    expect(at('hw2_wizard_fire', 'wiz_wall').map((l) => l.find((x) => x.startsWith('Damage')))).toEqual(['Damage: 16.', 'Damage: 24.', 'Damage: 32.', 'Damage: 38.'])
    expect(at('hw2_warlock_demonologist', 'war_dagger')[0][0]).toBe('Damage: 9.')
    expect(at('hw2_wizard_frost', 'wiz_barrier_ice')[0]).toContain('Cooldown: 24s.')
    expect(at('hw2_wizard_frost', 'wiz_frost_nova_freeze')[0]).toEqual(['Status Effect: Minor Freeze.', 'Cooldown: 0s.'])
    expect(at('hw2_paladin_guardian', 'pal_banner')[2].slice(0, 2)).toEqual(['Damage: +50%.', 'Attack Speed: +50%.'])
    // every hand-set line names a talent and a line some build sells
    const used = new Set([...builds.values()].flatMap((b) => [...b.numbers].flatMap(([k, ls]) => ls.flat().filter((x) => x.source === 'hand').map((x) => `${k.split(' ')[1]} ${x.key}`))))
    expect(Object.entries(HW2_TALENT_NUMBERS).flatMap(([id, keys]) => Object.keys(keys).map((k) => `${id} ${k}`)).filter((x) => !used.has(x))).toEqual([])
  })

  it('give Phantasmal Strike’s rays a flat 15 pure (HW2’s per point of intelligence, which AE has not)', () => {
    const assassin = hw2VariantsOf('rogue').find((v) => v.id === 'assassin')!
    const strike = builds.get('rogue')!.overlay.get(variantSkillPath(assassin, 'rog_mortal_strike'))!
    expect(strike).toMatch(/<string name="repeat-bind">phantasmal-repeats<\/string>[\s\S]*?<int name="pure">15<\/int>/)
    const phantasmal = writeSvalNode(get(parseSval(strike), 'modifier-skills')!.children.find((t) => text(t, 'id') === 'rog_mortal_strike_phantasmal')!)
    expect(phantasmal).not.toMatch(/Intelligence/)
  })

  it('make Sneak Attack AE’s Marksman (AE has no stealth worth playing) and drop Opportunist', () => {
    for (const v of ['assassin', 'shade']) {
      const sneak = skillOf('rogue', v, 'rog_sneak_attack')
      expect(sneak).not.toMatch(/SurpriseDamage|PlayerTargetedRange|rog_sneak_attack_debuff/)
      expect([...sneak.matchAll(/Modifiers::CriticalHit<\/string>\s*<float name="chance">([\d.]+)<\/float>\s*<float name="spell-chance">([\d.]+)</g)].map((m) => m[1] === m[2] && m[1])).toEqual(['0.1', '0.15', '0.2', '0.25'])
      // crits deal 2×: AE's 1.5× with the Marksman's spell ×1.33, attacks +0.5
      expect(sneak.match(/Modifiers::CritDamage<\/string>\s*<float name="attack-crit-dmg">0\.5<\/float>\s*<float name="spell-crit-dmg">1\.33</g)?.length).toBe(4)
      // the Marksman's prices
      expect([...sneak.matchAll(/<string name="category">(\w+)<\/string>\s*<int name="cost">(\d+)</g)].slice(0, 4).map((m) => `${m[1]} ${m[2]}`)).toEqual(['off2 1200', 'off3 2500', 'off4 4000', 'off5 5500'])
      expect(sneak).toContain('rog_sneak_attack_armorpen')
    }
  })

  it('write the counterattack’s damage into each level (its talent bind did nothing in play)', () => {
    for (const v of ['saboteur', 'shade']) {
      const evasion = parseSval(skillOf('rogue', v, 'rog_evasion'))
      const counter = writeSvalNode(get(evasion, 'modifier-skills')!.children.find((t) => text(t, 'id') === 'rog_evasion_counter')!)
      expect(counter).not.toContain('counter-dmg')
      expect([...counter.matchAll(/<string name="trigger">evade<\/string>[\s\S]*?<int name="physical">(\d+)</g)].map((m) => m[1])).toEqual(['15', '20', '25'])
    }
  })

  it('describe each build for Load custom: its line and its first six skills’ hover text', () => {
    for (const [base, b] of builds) {
      const guides = hw2BuildGuides(b)
      expect(guides.map((g) => g.id), base).toEqual(hw2VariantsOf(base).map((v) => hw2VariantClassId(v)))
      for (const g of guides) {
        expect(g.desc, g.id).toMatch(/^Hammerwatch 2 /)
        expect(g.name, g.id).toMatch(/^HW2 /)
        expect(g.skills.length, g.id).toBe(6)
        for (const s of g.skills) {
          expect(s.name, g.id).not.toBe('')
          expect(s.blurb, `${g.id} ${s.name}`).not.toBe('')
        }
      }
    }
  })

  it('leave no skill’s modifiers list empty, which threw in AE’s shop and left the player unloaded', () => {
    // a skill's levels load together (LoadIModifiers); a projectile's list loads alone
    for (const b of builds.values())
      for (const [p, t] of b.overlay) {
        if (!p.includes('/skills/')) continue
        expect(t, p).not.toMatch(/<array name="modifiers">\s*<\/array>/)
        expect(t, p).not.toMatch(/<array name="modifiers">\s*<array>\s*<\/array>/)
      }
  })

  // ---- the user's play of all 20 builds (2026-12-10) ----------------------

  const skillOf = (base: Hw2ClassId, id: string, stem: string): string => {
    const v = hw2VariantsOf(base).find((x) => x.id === id)!
    return builds.get(base)!.overlay.get(variantSkillPath(v, stem))!
  }
  const allFiles = (): Array<[string, string]> => [...builds.values()].flatMap((b) => [...b.overlay, ...b.files.map((f) => [f.path, f.text] as [string, string])])

  it('keep Haste up: no stamina test left to end it, and no shop text of stamina', () => {
    expect(skillOf('wizard', 'storm', 'wiz_haste')).not.toMatch(/stamina/i)
    for (const [p, t] of allFiles()) {
      if (/^tweak\/buffs\//.test(p)) expect(t, p).not.toMatch(/<s>stamina<\/s>/)
      expect(t.match(/<string name="(?:alt-)?description">[^<]*<\/string>/g)?.filter((d) => /stamina/i.test(d)) ?? [], p).toEqual([])
    }
    const sold = new Set(allFiles().flatMap(([, t]) => [...t.matchAll(/<string name="id">([\w]+)<\/string>/g)].map((m) => m[1])))
    expect(Object.keys(HW2_AE_DESCS).filter((id) => !sold.has(id))).toEqual([])
  })

  it('charge a channel a few mana a tick, so the tornado and Zealous Onslaught last while held', () => {
    for (const [base, id, stem] of [['rogue', 'bladedancer', 'rog_whirling_death'], ['paladin', 'zealot', 'pal_zealous_onslaught']] as const) {
      const costs = [...skillOf(base, id, stem).matchAll(/<int name="mana-cost">(\d+)<\/int>/g)].map((m) => Number(m[1]))
      expect(costs.length, stem).toBeGreaterThan(0)
      expect(Math.max(...costs), stem).toBeLessThanOrEqual(5)
    }
  })

  it('give no Modifiers::Damage a vector multiplier (AE reads a float), and give Crusader its stacks’ damage', () => {
    const vectorMul = (n: SvalNode): boolean =>
      (n.tag === 'dict' && text(n, 'class') === 'Modifiers::Damage' && n.children.some((c) => c.tag === 'vec2' && /mul$/.test(c.name ?? ''))) || n.children.some(vectorMul)
    for (const [p, t] of allFiles()) {
      if (!p.endsWith('.sval')) continue
      let root: SvalNode
      try {
        root = parseSval(expandSvalMacros(t.replace(/<loader[^>]*>[^<]*<\/loader>/, '')))
      } catch {
        continue
      }
      expect(vectorMul(root), p).toBe(false)
    }
    expect(skillOf('paladin', 'crusader', 'pal_crusader')).not.toContain('crusader-dmg')
    const stacks = builds.get('paladin')!.overlay.get('tweak/buffs/stacks_paladin_crusader.sval')!
    expect(stacks.match(/<vec2 name="dmg-mul">[\d.]+ [\d.]+<\/vec2>/g)?.length).toBeGreaterThan(0)
  })

  it('heal flat over time where HW2 multiplied a regeneration AE has none of (Natural Mending, the smoke)', () => {
    const ranger = builds.get('ranger')!.overlay.get('tweak/buffs/buffs_ranger.sval')!
    expect(ranger).not.toContain('HealthRegen')
    expect(ranger).toMatch(/Modifiers::AttribAdd<\/string>\s*<float name="health-regen">2<\/float>/)
  })

  it('carry none of the projectile parts only HW2 has', () => {
    for (const [p, t] of allFiles()) expect(t, p).not.toMatch(/Projectile::(TimeToLive|Retargeter|DirectionSteering|AttachedLoopingSound)/)
  })

  it('write the Shadow Tendrils’ damage into the stack that shoots them, and the poison into the Fumes clouds', () => {
    const tendrils = allFiles().filter(([p]) => /shadow_tendril/.test(p))
    expect(tendrils.length).toBeGreaterThan(0)
    for (const [p, t] of tendrils) expect(t, p).not.toContain('-bind">tendril-dmg')
    expect(skillOf('warlock', 'shadow', 'war_shadow_tendrils')).not.toContain('war_shadow_tendrils_flames')
    const rogue = builds.get('rogue')!.overlay
    // AE's poison: a buff that ticks (poison.ts)
    const poison = [1, 2, 3].map((k) => /buffs_rogue\.sval:hw2_poison_(\d+)/.exec(rogue.get(`players/rogue/units/rog_smoke_cloud__physical__shade_rog_smoke_cloud_poison_${k}.inc`)!)?.[1])
    expect(poison).toEqual(['5', '8', '12'])
    const tendril = [1, 2, 3].map((_, k) => /buffs_warlock\.sval:hw2_poison_(\d+)/.exec(builds.get('warlock')!.overlay.get(`players/warlock/units/shadow_tendril__shadow_${k === 0 ? 'b' : `r${k}`}.inc`)!)?.[1])
    expect(tendril).toEqual(['17', '23', '29'])
  })

  it('stun enemies in the Shade’s smoke, its other picks HW2’s', () => {
    const cloud = builds.get('rogue')!.overlay.get('players/rogue/units/rog_smoke_cloud__physical__shade_b.inc')!
    expect(cloud).toContain('tweak/buffs/buffs_rogue.sval:smoke_cloud_stun')
    const buffs = builds.get('rogue')!.overlay.get('tweak/buffs/buffs_rogue.sval')!
    expect(buffs).toMatch(/<dict name="smoke_cloud_stun">[\s\S]*?<bool name="disarm">true<\/bool>/)
    const shade = hw2VariantsOf('rogue').find((v) => v.id === 'shade')!
    expect(skillOf('rogue', 'shade', 'rog_sneak_attack')).not.toContain('stacks_rogue_ambush')
    expect(shade.actives).not.toContain('rog_shadow_step')
  })

  it('dash the Assassin through the mob, cutting each enemy, then out untouchable', () => {
    const root = parseSval(skillOf('rogue', 'assassin', 'rog_shadow_step'))
    const skill = get(root, 'skill')!
    expect(text(skill, 'class')).toBe('Skills::Charge')
    expect(text(skill, 'stop-on-hit')).toBe('false')
    expect(Number(text(skill, 'dist'))).toBeGreaterThan(80)
    // every enemy in the path takes the table's 40, 60, 80 by rank
    expect(writeSvalNode(get(skill, 'hit-effects')!)).toContain('<string name="physical-bind">ambush-dmg</string>')
    const rankDmg = [text(get(skill, 'binds'), 'ambush-dmg'), ...(get(root, 'modifier-skills')!.children.find((t) => text(t, 'id') === 'rog_shadow_step_rank')!.children.flatMap((c) => (c.name === 'skill' ? [c] : c.name === 'upgrades' ? c.children : [])).map((l) => text(get(l, 'binds'), 'ambush-dmg')))]
    expect(rankDmg).toEqual(['40', '60', '80'])
    const finish = writeSvalNode(get(skill, 'finish-effects')!)
    expect(finish).toContain('buffs_rogue.sval:shadow_step_escape')
    // Recuperation's buff comes from the talent's own finish effects, not a bind (play: the bind never landed)
    expect(finish).not.toContain('recup')
    // no stealth stack, no Ambush stack, and the Assassin's Sneak Attack is the Shade's
    for (const [p, t] of allFiles()) expect(t, p).not.toMatch(/stacks_rogue(_ambush)?\.sval:(shadow_step|ambush)\b/)
    expect(skillOf('rogue', 'assassin', 'rog_sneak_attack')).toBe(skillOf('rogue', 'shade', 'rog_sneak_attack').split('/shade/').join('/assassin/'))
    const buffs = builds.get('rogue')!.overlay.get('tweak/buffs/buffs_rogue.sval')!
    expect(buffs).toMatch(/<dict name="shadow_step_escape">[\s\S]*?<vec2 name="dmg-taken-mul">0 0<\/vec2>/)
    // Shadow Recuperation: each spell cast gives 1, 2, 4 health and mana a second for 5 s (AE's warlock-style trigger), no cooldown
    const recup = get(root, 'modifier-skills')!.children.find((t) => text(t, 'id') === 'rog_shadow_step_heal')!
    expect(writeSvalNode(recup)).not.toContain('name="cooldown"')
    expect([...writeSvalNode(recup).matchAll(/Modifiers::TriggerEffect<\/string>\s*<string name="trigger">castspell<\/string>\s*<bool name="target-self">true<\/bool>[\s\S]*?shadow_step_recup_(\d)/g)].map((m) => m[1])).toEqual(['1', '2', '3'])
    expect(writeSvalNode(recup)).not.toContain('finish-effects')
    // Mortal Strike's Life Leech: each enemy a spell hits heals 2, then 4 (a trigger, not a talent bind)
    const leech = parseSval(skillOf('rogue', 'assassin', 'rog_mortal_strike'))
    const lt = writeSvalNode(get(leech, 'modifier-skills')!.children.find((t) => text(t, 'id') === 'rog_mortal_strike_leech')!)
    expect(lt).not.toMatch(/leech-amount|SkillDamageLeeching/)
    expect([...lt.matchAll(/<string name="trigger">spellhit<\/string>\s*<bool name="target-self">true<\/bool>[\s\S]*?<string name="class">Heal<\/string>\s*<int name="heal">(\d+)</g)].map((m) => m[1])).toEqual(['2', '4'])
    expect([1, 2, 3].map((k) => new RegExp(`<dict name="shadow_step_recup_${k}">[\\s\\S]*?<float name="health-regen">([\\d.]+)<`).exec(buffs)?.[1])).toEqual(['1', '2', '4'])
  })

  it('give the Demonologist Demon’s Tail and Aura of Atrophy beside its fiends', () => {
    const demo = hw2VariantsOf('warlock').find((v) => v.id === 'demonologist')!
    expect(demo.actives).toContain('war_demons_tail')
    expect(demo.passives).toEqual(['war_aura', 'war_demonic_resolve'])
  })

  it('make the Frost Barrier a tank: a mana shield that chills, and ice layers that each take a whole hit', () => {
    const barrier = skillOf('wizard', 'frost', 'wiz_barrier')
    expect(barrier).not.toContain('stacks_wizard.sval:barrier_1')
    expect(barrier).not.toContain('block-amount')
    // the ice talent's cast raises the barrier and its layers
    const ice = get(parseSval(barrier), 'modifier-skills')!.children.find((t) => text(t, 'id') === 'wiz_barrier_ice')!
    expect(writeSvalNode(ice)).toMatch(/<string name="buff-bind">barrier<\/string>[\s\S]*<string name="buff-bind">barrier-ice<\/string>/)
    const stacks = builds.get('wizard')!.overlay.get('tweak/buffs/stacks_wizard_barrier.sval')!
    const ids = [...stacks.matchAll(/<string name="id">([\w]+)<\/string>/g)].map((m) => m[1])
    // the layers first: a conditional finds only stacks already loaded
    expect(ids).toEqual(['barrier_ice_1', 'barrier_ice_2', 'barrier_ice_3', 'barrier_1', 'barrier_2', 'barrier_3'])
    expect(stacks.match(/Modifiers::ShieldBlock/g)?.length).toBe(3)
    expect(stacks.match(/<int name="any">100000<\/int>/g)?.length).toBe(3)
    expect(stacks).toContain('tweak/buffs/buffs.sval:sorc_frost_shield')
    expect(stacks).toContain('tweak/buffs/status_effects.sval:freeze_minor')
  })

  it('keep the duplicate until it takes its hits, more hits by rank', () => {
    const dup = skillOf('wizard', 'arcanist', 'wiz_duplicate')
    expect(dup).not.toMatch(/Duration/)
    const units = [...builds.get('wizard')!.overlay].filter(([p]) => /units\/duplicate__.*arcanist/.test(p))
    expect(units.map(([, t]) => /<int name="stacks">(\d+)<\/int>/.exec(t)?.[1]).sort()).toEqual(['5', '7', '9'])
    for (const [p, t] of units) expect(t, p).toContain('<int name="ttl">-1</int>')
  })

  it('write the numbers a summon reads from another skill: the wolf’s pack-leader nova', () => {
    for (const [p, t] of builds.get('ranger')!.overlay) {
      if (/units\/wolf__.*beastmaster/.test(p)) expect(t, p).not.toContain('projectiles-bind')
      if (/spectral_wolf__.*beastmaster/.test(p)) expect(t, p).not.toMatch(/-bind">(str|int)-dmg/)
    }
  })

  it('poison through AE’s poison buff, never a poison damage AE ignores', () => {
    for (const [base, b] of builds) {
      const buffs = b.overlay.get(`tweak/buffs/buffs_${base}.sval`) ?? ''
      for (const [p, t] of b.overlay) {
        expect(t.match(/<\w+ name="poison(?:-bind)?">[^<]*</g) ?? [], p).toEqual([])
        // every buff named is in the class's file, and every macro read is set
        for (const m of t.matchAll(/buffs_(\w+)\.sval:hw2_poison_(\d+)/g)) {
          expect(m[1], p).toBe(base)
          expect(buffs, `${p} names hw2_poison_${m[2]}`).toContain(`<dict name="hw2_poison_${m[2]}">`)
        }
        for (const m of t.matchAll(/<string name="buff">(\w+_POISON)<\/string>/g)) {
          const setters = [...b.overlay.values()].filter((u) => new RegExp(`%replace ${m[1]} \\S+`).test(u))
          expect(setters.length, `${p} reads ${m[1]}`).toBeGreaterThan(0)
        }
      }
    }
    // a tick of half the number every 500 ms, for 2.5 s, tagged as AE's poisons are
    const warlock = builds.get('warlock')!.overlay.get('tweak/buffs/buffs_warlock.sval')!
    expect(warlock).toMatch(/<dict name="hw2_poison_17">\s*<int name="duration">2500<\/int>[\s\S]*?<string>poison<\/string>[\s\S]*?<int name="freq">500<\/int>[\s\S]*?<int name="physical">9<\/int>/)
    // the dagger's poison half: 4 a second
    const dagger = get(get(parseSval(skillOf('warlock', 'shadow', 'war_dagger')), 'skill'), 'binds')
    expect(text(dagger, 'dagger-dmg__poison__poison_buff')).toBe('tweak/buffs/buffs_warlock.sval:hw2_poison_4')
    // the toxic trap's clouds: 6, 11, 17 a second
    const rogue = builds.get('rogue')!.overlay
    expect([1, 2, 3].map((k) => /%replace DAMAGE_POISON \S+:hw2_poison_(\d+)/.exec(rogue.get(`players/rogue/units/rog_trap_toxic_cloud_${k}__physical.unit`)!)?.[1])).toEqual(['6', '11', '17'])
  })

  it('drop the Poisoner’s own bonus, which never applied in play, and keep Coated Blades', () => {
    const poisoner = skillOf('rogue', 'saboteur', 'rog_poisoner')
    expect(poisoner).not.toMatch(/DamageMulAdd|Modifiers::Damage|has tag/)
    // no empty modifiers left on the passive itself
    expect(get(get(parseSval(poisoner), 'skill')!, 'modifiers')).toBeUndefined()
    // Coated Blades poisons for 3, 4, 5 a second
    expect([...poisoner.matchAll(/int-poison-mul__poison_buff">[^<]*hw2_poison_(\d+)/g)].map((m) => m[1])).toEqual(['0', '3', '4', '5'])
  })

  it('list the talents a rank still takes the numbers of, and only those known', () => {
    const lost = [...builds.values()].flatMap((b) => b.notes).filter((n) => n.includes('talent numbers lost under the ranks:'))
    // Toxic Traps, Banner of Protection and Vicious Bites mutate their summon; Explosive Demise isn't sold
    expect(lost).toEqual([])
    const mutating = [...builds.values()].flatMap((b) => b.notes).flatMap((n) => /talent (\w+) mutates the summon/.exec(n)?.[1] ?? [])
    expect([...new Set(mutating)].sort()).toEqual(['pal_banner_protection', 'ran_wolf_bleeding', 'rog_trap_toxic'])
    expect(skillOf('warlock', 'demonologist', 'war_summon_fiends')).not.toContain('war_summon_fiends_explosive')
  })

  it('give the dash’s bomb its own damage, with Grenade’s stat still on top', () => {
    const bomb = builds.get('rogue')!.overlay.get('players/rogue/projectiles/rog_bomb_explode__physical.inc')!
    expect(bomb).toMatch(/%if DASH\s*<dict>\s*<string name="class">Damage<\/string>\s*<int name="physical">30<\/int>/)
    expect(bomb).toContain('<string name="physical-bind">grenade_damage</string>')
  })

  it('throw a toxic trap with the rank’s numbers and the talent level’s cloud', () => {
    const trap = parseSval(skillOf('rogue', 'saboteur', 'rog_trap'))
    const toxic = get(trap, 'modifier-skills')!.children.find((t) => text(t, 'id') === 'rog_trap_toxic')!
    const levels = [get(toxic, 'skill')!, ...get(toxic, 'upgrades')!.children]
    const rogue = builds.get('rogue')!.overlay
    levels.forEach((l, k) => {
      const projectile = /<string name="projectile">([^<]+)<\/string>/.exec(writeSvalNode(get(l, 'actions')!))![1]
      expect(rogue.get(projectile), projectile).toContain(`<string name="unit-bind">trap-unit__rog_trap_toxic_${k + 1}</string>`)
      expect(text(get(l, 'binds'), 'trap-unit')).toBeUndefined()
    })
    // rank 2 (the rank talent's second level) with level 3: 57 damage, and the third cloud
    const rank = get(trap, 'modifier-skills')!.children.find((t) => text(t, 'id') === 'rog_trap_rank')!
    const copy = text(get(get(rank, 'upgrades')!.children[0], 'binds'), 'trap-unit__rog_trap_toxic_3')!
    expect(copy).toMatch(/rog_trap_toxic__.*r2_rog_trap_toxic_3\.unit$/)
    const inc = rogue.get(/%include "([^"]+)"/.exec(rogue.get(copy)!)![1])!
    expect(inc).toContain('<int name="physical">38</int>')
    expect(inc).toContain('<int name="lightning">19</int>')
    expect(inc).toMatch(/rog_trap_toxic_cloud_3__\w+\.unit/)
  })

  it('give the wolf’s bond and mark without binds, so its bleed can mutate it', () => {
    const ranger = builds.get('ranger')!.overlay
    const wolves = [...ranger].filter(([p]) => /units\/wolf__.*beastmaster.*\.inc$/.test(p))
    expect(wolves.length).toBe(12)
    for (const [p, t] of wolves) {
      expect(t, p).not.toMatch(/protection-buff|coordinated-buff/)
      expect(t, p).toContain('<string name="buff">tweak/buffs/buffs_ranger.sval:wolf_coordinated</string>')
      // one unconditional aura marks the friends near the wolf (play: the ranger's aura never marked the wolf)
      expect(t, p).toMatch(/<string name="class">CompositeActorAuraSkill<\/string>\s*<string name="buff">tweak\/buffs\/buffs_ranger\.sval:wolf_near<\/string>[\s\S]*?<int name="range">100<\/int>/)
      expect(t, p).not.toMatch(/wolf_guard/)
    }
    // Protective Bond: the ranger takes 10/20/30% less while near a wolf
    const wolf = skillOf('ranger', 'beastmaster', 'ran_summon_wolf')
    expect(wolf).not.toContain('Modifiers::Aura')
    expect([...wolf.matchAll(/Modifiers::Armor<\/string>\s*<float name="dmg-taken-mul">([\d.]+)<\/float>\s*<bool name="cond-target-self">true<\/bool>\s*<array name="conditional">\s*<s>buff<\/s>\s*<s>has<\/s>\s*<s>tweak\/buffs\/buffs_ranger\.sval:wolf_near<\/s>/g)].map((m) => m[1])).toEqual(['0.9', '0.8', '0.7'])
    const buffs = ranger.get('tweak/buffs/buffs_ranger.sval')!
    expect(buffs).toMatch(/<dict name="wolf_near">(?:(?!<\/dict>)[\s\S])*special\/icons\/protection\.unit/)
    expect(buffs).not.toMatch(/wolf_guard/)
    expect(buffs).not.toMatch(/<dict name="wolf_coordinated">(?:(?!<\/dict>)[\s\S])*icon/)
  })
})
