import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseSval } from '../src/generator/ae/sval'
import type { SvalNode } from '../src/generator/ae/sval'
import { expandSvalMacros } from '../src/generator/custom/hw2/classes/macros'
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
      <dict name="skill"><int name="skill-cost">2</int></dict>
      <array name="upgrades"><dict><int name="skill-cost">3</int></dict></array>
    </dict>
    <dict>
      <string name="name">.skills.test.up2.name</string>
      <string name="id">test_small</string>
      <string name="tier">master</string>
      <array name="blocked-by-skills"><s>test_big</s></array>
      <dict name="skill"><int name="skill-cost">1</int></dict>
    </dict>
    <dict>
      <string name="id">test_needs_small</string>
      <array name="required-skills"><s>test_small</s></array>
    </dict>
    <dict>
      <string name="id">test_dropped</string>
    </dict>
  </array>
</dict>`

const CTX: SkillContext = {
  lang: LANG,
  weapons: { main: [{ element: 'ice', damage: 10 }], off: [{ element: 'physical', damage: 30 }] },
  owned: false,
  column: 'off',
  drop: new Set(['test_dropped']),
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
    expect(talents.map((t) => text(t, 'id'))).toEqual(['test_bolt_rank', 'test_big'])
    const big = talents[1]
    expect([text(big, 'name'), text(big, 'category'), text(big, 'cost'), text(big, 'lvl')]).toEqual(['Big', 'off2', '1200', '1'])
    const up = get(big, 'upgrades')!.children[0]
    expect([text(up, 'name'), text(up, 'category'), text(up, 'cost'), text(up, 'lvl')]).toEqual(['Big II', 'off3', '1800', '2'])
    const notes = translateSkill(SKILL, CTX).notes
    expect(notes).toContain('talent test_small left out: it excludes test_big, kept first')
    expect(notes).toContain('talent test_needs_small left out: it needs test_small')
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
    const r = translateUnit(UNIT, { weapons: { main: [{ element: 'ice', damage: 14 }], off: [] } })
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
      }
    })
    expect(r.text).toContain('<string name="physical-bind">proj-damage</string>')
    expect(r.text).toContain('<string name="poison-bind">proj-damage__poison</string>')
  })

  it('leaves a unit with neither alone', () => {
    const plain = '<unit><behavior class="NewProjectile"></behavior></unit>'
    expect(translateUnit(plain, { weapons: { main: [], off: [] } })).toMatchObject({ text: plain, changed: false })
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
        expect(skills.slice(0, 6)).toEqual([v.attack, ...v.actives, ...v.passives].map((s) => `hw2/${variantSkillPath(v, s)}`))
        expect(skills.length).toBeGreaterThan(6)
        // the twin's misc skills as the build's own copies, AE's shared ones as they are
        for (const s of skills.slice(6)) expect(s.startsWith('players/shared/') || s.startsWith(`hw2/players/${base}/skills/${v.id}/`), s).toBe(true)
        for (const s of skills.slice(6).filter((x) => x.startsWith('hw2/'))) expect(b.files.some((f) => f.path === s), s).toBe(true)
      }
      expect(b.files.find((f) => f.path === `players/colors_hw2_${base}.sval`)!.text).toContain(`<string name="plr-class">${hw2VariantClassId(hw2VariantsOf(base)[0])}</string>`)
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
  })
})
