import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseSval } from '../src/generator/ae/sval'
import type { SvalNode } from '../src/generator/ae/sval'
import { expandSvalMacros } from '../src/generator/custom/hw2/classes/macros'
import { bakeSummons } from '../src/generator/custom/hw2/classes/summons'
import { plainText, translateSkill, translateUnit } from '../src/generator/custom/hw2/classes/translate'
import type { SkillContext } from '../src/generator/custom/hw2/classes/translate'
import { buildHw2ClassMod, parseLang, variantSkillPath } from '../src/generator/custom/hw2/classes/build'
import type { Hw2ClassSources } from '../src/generator/custom/hw2/classes/build'
import { HW2_CLASS_BASES, HW2_DASHES, HW2_VARIANTS, hw2VariantClassId, hw2VariantsOf } from '../src/generator/custom/hw2/classes/variants'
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
  weapons: { main: [{ element: 'ice', damage: 10 }], off: [{ element: 'physical', damage: 30 }] },
  owned: false,
  column: 'off',
  drop: new Set(['test_dropped']),
  stats: { str: 12, dex: 16, int: 12, lvl: 1 },
  unitBinds: new Map([['proj-damage', 'main']])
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

  it('turns weapon damage flat: the bind scaled by the hand, a constant per element', () => {
    const binds = get(get(out, 'skill'), 'binds')!
    expect(text(binds, 'proj-damage')).toBe('15')
    expect(get(binds, 'proj-damage')!.tag).toBe('int')
    expect(text(binds, 'other')).toBe('3')
    const dmg = get(get(get(out, 'skill'), 'actions'), 'hit')!.children[0]
    expect(text(dmg, 'physical')).toBe('60')
    expect(get(dmg, 'off-hand')).toBeUndefined()
  })

  it('sells a bought skill in its tier column, and its ranks as a talent', () => {
    expect(text(out, 'starting-level')).toBe('0')
    expect([text(out, 'category'), text(out, 'cost'), text(out, 'lvl')]).toEqual(['off2', '1200', '1'])
    expect(get(out, 'upgrades')!.children).toEqual([])
    const talents = get(out, 'modifier-skills')!.children
    const rank = talents[0]
    expect(text(rank, 'id')).toBe('test_bolt_rank')
    expect(text(rank, 'name')).toBe('Test Bolt II')
    expect([text(rank, 'category'), text(rank, 'cost')]).toEqual(['off2', '1800'])
    expect(text(get(get(rank, 'skill'), 'binds'), 'proj-damage')).toBe('20')
    const later = get(rank, 'upgrades')!.children
    expect(later.map((u) => [text(u, 'name'), text(u, 'category'), text(u, 'cost'), text(u, 'lvl')])).toEqual([['Test Bolt III', 'off3', '2400', '2']])
  })

  it('keeps the first of talents that block each other, and drops those asked and those needing a dropped one', () => {
    const talents = get(out, 'modifier-skills')!.children
    expect(talents.map((t) => text(t, 'id'))).toEqual(['test_bolt_rank', 'test_big', 'test_armor'])
    const big = talents[1]
    expect([text(big, 'name'), text(big, 'category'), text(big, 'cost'), text(big, 'lvl')]).toEqual(['Big', 'off2', '1200', '1'])
    const up = get(big, 'upgrades')!.children[0]
    expect([text(up, 'name'), text(up, 'category'), text(up, 'cost'), text(up, 'lvl')]).toEqual(['Big II', 'off3', '1800', '2'])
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
  it('deals the main hand flat, in the build element, with its hit effect and scene', () => {
    const r = translateUnit(UNIT, { weapons: { main: [{ element: 'ice', damage: 14 }], off: [] }, stats: {} })
    expect(r.changed).toBe(true)
    expect([...r.binds]).toEqual([['proj-damage', 'main']])
    expect(r.text).toContain('<string name="ice-bind">proj-damage</string>')
    expect(r.text).not.toContain('PlayerDamage')
    expect(r.text).not.toContain('PlayerWizardVisual')
    expect(r.text).toContain('<string name="fx-bind">proj-ice-hit-fx</string>')
    expect(r.text).toContain('<scenes default="ice">')
  })

  it('splits a two-element weapon into a bind per element', () => {
    const r = translateUnit(UNIT, {
      weapons: {
        main: [
          { element: 'physical', damage: 9 },
          { element: 'poison', damage: 9 }
        ],
        off: []
      },
      stats: {}
    })
    expect(r.text).toContain('<string name="physical-bind">proj-damage</string>')
    expect(r.text).toContain('<string name="poison-bind">proj-damage__poison</string>')
  })

  it("deals stat damage flat at the build's level-1 stats, and leaves stats it has no number for", () => {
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
    const r = translateUnit(wolf, { weapons: { main: [], off: [] }, stats: { int: 12, lvl: 1 } })
    expect(r.changed).toBe(true)
    expect(r.binds.get('int-dmg')).toEqual({ stat: 'int', times: 12 })
    expect(r.text).toContain('<string name="ice-bind">int-dmg</string>')
    expect(r.text).toContain('<int name="physical">2</int>')
    expect(r.text).toContain('<string name="stat">armor</string>')
    // the skill's bind becomes the flat amount: 0.5 × 12
    const skill = '<dict><string name="id">wolves</string><dict name="skill"><dict name="binds"><float name="int-dmg">0.5</float></dict></dict></dict>'
    const out = parseSval(translateSkill(skill, { ...CTX, owned: true, unitBinds: r.binds }).text)
    expect(text(get(get(out, 'skill'), 'binds'), 'int-dmg')).toBe('6')
  })

  it('leaves a unit with neither alone', () => {
    const plain = '<unit><behavior class="NewProjectile"></behavior></unit>'
    expect(translateUnit(plain, { weapons: { main: [], off: [] }, stats: {} })).toMatchObject({ text: plain, changed: false })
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
    expect(named).toEqual(['players/ranger/units/wolf__beast_b.unit', 'players/ranger/units/wolf__beast_r1.unit', 'players/ranger/units/wolf__beast_r2.unit'])
  })

  it('runs the unit translation again over a copy, once its binds are written in', () => {
    const fiend = {
      'players/ranger/units/fiend.unit':
        '<unit><behavior class="PlayerOwnedActor"><dict><string name="class">StatBasedDamage</string><string name="type">physical</string><string name="stat-bind">dmg-stat</string><float name="amount">0.5</float></dict></behavior></unit>'
    } as Record<string, string>
    const skill =
      '<dict><string name="id">f</string><dict name="skill"><dict name="binds"><string name="u">players/ranger/units/fiend.unit</string><string name="dmg-stat">str</string></dict></dict></dict>'
    const done = bakeSummons(skill, {
      base: 'ranger',
      variant: 'x',
      read: (p) => fiend[p] ?? null,
      finish: (t) => translateUnit(t, { weapons: { main: [], off: [] }, stats: { str: 12 } }).text
    })
    expect(done.files.get('players/ranger/units/fiend__x_b.unit')).toContain('<int name="physical">6</int>')
  })

  it('leaves a skill with no summon as it is', () => {
    const plain = '<dict><string name="id">x</string><dict name="skill"><dict name="binds"><int name="a">1</int></dict></dict></dict>'
    expect(bakeSummons(plain, ctx)).toMatchObject({ text: plain, notes: [] })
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
})

describe.skipIf(!HAS_HW2 || !HAS_AE)('the HW2 class mods, built from the installs', () => {
  const hw2 = hw2Sources(HW2_ROOT)!
  const stock = stockSource(AE_ROOT)!
  const dec = new TextDecoder()
  const sources: Hw2ClassSources = {
    read: (p) => {
      const f = hw2.primary.read(p)
      return f === null ? null : dec.decode(f.data)
    },
    lang: parseLang(readFileSync(join(HW2_ROOT, 'res', 'language', 'english', 'skills.lang'), 'utf8')),
    aeClasses: stock.read('players/classes.sval') ?? '',
    aeColors: stock.read('players/colors.sval') ?? '',
  aeRead: (p: string) => stock.read(p)
  }
  const bases = Object.keys(HW2_CLASS_BASES) as Hw2ClassId[]
  const builds = new Map(bases.map((b) => [b, buildHw2ClassMod(b, sources)]))

  it('translate every skill: no stamina, no weapon damage, a price on everything sold', () => {
    for (const [base, b] of builds) {
      for (const [path, t] of b.overlay) {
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
      expect(b.notes.filter((n) => n.includes('owned from the start')), base).toEqual([])
    }
    // Inner Flame's buff: its fire damage stays, its fire resistance goes
    const buffs = builds.get('paladin')!.overlay.get('tweak/buffs/buffs_paladin.sval')!
    expect(buffs).toContain('inner_flame_1')
    expect(buffs).not.toMatch(/resistance/i)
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
  })
})
