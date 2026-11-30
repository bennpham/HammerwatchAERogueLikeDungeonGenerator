// The player presets with class mods loaded (players/presets.ts): the HW2
// ones scale a mod's classes like AE's, and campaign presets name the player
// preset they start on. Fixtures: made-up mods (classModFixtures).
import { describe, expect, it } from 'vitest'
import { CAMPAIGN_PRESETS, HW2_CAMPAIGN_PRESETS } from '../src/generator'
import {
  PLAYER_PRESETS,
  PLAYER_STOCK,
  buildPlayerData,
  hw2Multipliers,
  levelsKey,
  modIdOfKey,
  parseClassNames,
  parseClasses,
  parseSkillFile,
  playerPresetById,
  presetModTweaks,
  prunePlayerTweaks,
  statKey,
  unlockKey,
  validatePlayerTweaks
} from '../src/generator/players'
import type { ClassModSnapshot } from '../src/generator/players'
import { ALPHA, BETA, MELEE_SPEED, classesFile } from './classModFixtures'

/** A root skill bought in the shop, as a class's skills 2 and 3 are. */
function boughtSkill(id: string): string {
  return `<dict>
	<string name="name">${id}</string>
	<string name="id">${id}</string>
	<string name="category">off1</string>
	<int name="cost">800</int>
	<dict name="skill">
		<int name="cooldown">500</int>
		<dict name="binds">
			<int name="proj-damage">20</int>
		</dict>
	</dict>
</dict>`
}

/** A mod whose class's skills 2 and 3 are its own, to buy. */
const GAMMA: ClassModSnapshot = (() => {
  const skills = ['players/mage/skills/mg_bolt.sval', 'players/mage/skills/mg_misc_health.sval', 'players/mage/skills/mg_nova.sval', 'players/mage/skills/mg_storm.sval']
  const text = classesFile('mage', 'Mage', [...skills, MELEE_SPEED])
  return {
    id: 'gamma',
    label: 'Mage',
    origin: 'workshop',
    classes: parseClasses(text).map((c) => ({ ...c, file: 'players/classes_mage.sval', name: parseClassNames(text).get(c.id) })),
    skills: skills.map((p) => parseSkillFile(p, boughtSkill(p.replace(/^.*\//, '').replace('.sval', '')))),
    files: [],
    replaces: []
  }
})()

const DATA = buildPlayerData(PLAYER_STOCK, [ALPHA, BETA, GAMMA])
const HW2_LEVELS = [1, 10, 25, 50] as const
const stockPart = (t: Record<string, number>) => Object.fromEntries(Object.entries(t).filter(([k]) => modIdOfKey(k) === undefined))

describe('player presets with class mods loaded', () => {
  it('set AE’s classes exactly as without them', () => {
    for (const preset of PLAYER_PRESETS) expect(stockPart(preset.build(DATA)), preset.id).toEqual(preset.build())
  })

  it('give the generic and original presets nothing for the mods', () => {
    for (const id of ['dungeon-rebalanced', 'original', 'original-rebalanced']) {
      expect(presetModTweaks(playerPresetById(id)!, DATA), id).toEqual({})
    }
  })

  it('validate cleanly, the mods’ settings included', () => {
    for (const preset of PLAYER_PRESETS) expect(validatePlayerTweaks(preset.build(DATA), DATA).errors, preset.id).toEqual([])
  })

  it('scale a mod class’s body by the seven AE classes’ HW2 growth', () => {
    for (const level of HW2_LEVELS) {
      const t = playerPresetById(`hw2-level-${level}`)!.build(DATA)
      const m = hw2Multipliers(level)
      // the fixture classes start at 100 health, 45 mana, 0.7 mana/s
      expect(t[statKey('alpha~knight', 'base-health')], `level ${level}`).toBe(Math.round(100 * m.health))
      expect(t[statKey('beta~rogue', 'base-mana')], `level ${level}`).toBe(Math.round(45 * m.mana))
      expect(t[statKey('alpha~knight', 'base-mana-regen')], `level ${level}`).toBe(Math.round(0.7 * m.manaRegen * 100) / 100)
    }
    // the growth itself climbs with the level
    expect(hw2Multipliers(50).health).toBeGreaterThan(hw2Multipliers(1).health)
  })

  it('own a mod class’s skills 2 and 3 when they are its own to buy, and sell its upgrades to tier 99', () => {
    const t = playerPresetById('hw2-level-1')!.build(DATA)
    expect(t[unlockKey('gamma~mg_nova')]).toBe(1)
    expect(t[unlockKey('gamma~mg_storm')]).toBe(1)
    expect(t[unlockKey('gamma~mg_bolt')]).toBeUndefined()
    // the fixture knight's skill 2 is AE's melee speed: not its to own
    expect(Object.keys(t).filter((k) => k.startsWith('player.alpha~') && k.endsWith('.starting-level'))).toEqual([])
    expect(t[levelsKey('alpha~kn_sword:kn_sword_dmg')]).toBe(99)
  })
})

describe('campaign presets and the player preset they start on', () => {
  it('carry exactly the player preset they name', () => {
    const named = [...CAMPAIGN_PRESETS, ...HW2_CAMPAIGN_PRESETS].filter((p) => p.playerPreset !== undefined)
    expect(named.length).toBeGreaterThanOrEqual(HW2_CAMPAIGN_PRESETS.length)
    for (const preset of named) {
      const player = playerPresetById(preset.playerPreset!)
      expect(player, preset.id).toBeDefined()
      expect(preset.build().playerTweaks, preset.id).toEqual(prunePlayerTweaks(player!.build()))
    }
  })

  it('leave every HW2 campaign preset naming one', () => {
    for (const preset of HW2_CAMPAIGN_PRESETS) expect(preset.playerPreset, preset.id).toMatch(/^hw2-level-/)
  })
})
