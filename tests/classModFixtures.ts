// Made-up workshop class mods for the class-mod tests (never a real mod's files).
import { parseClassNames, parseClasses, parseSkillFile } from '../src/generator/players'
import type { ClassModSnapshot } from '../src/generator/players'

export const MELEE_SPEED = 'players/shared/skills/shared_speed_melee.sval'

export function classesFile(id: string, name: string, skills: string[]): string {
  return [
    '<loader order="1">PlayerClass::LoadMultiple</loader>',
    '',
    '<array>',
    '\t<dict>',
    `\t\t<string name="id">${id}</string>`,
    `\t\t<string name="unit">players/${id}/${id}.unit</string>`,
    '\t\t<array name="skills">',
    ...skills.map((s) => `\t\t\t<string>${s}</string>`),
    '\t\t</array>',
    '\t\t<int name="base-health">100</int>',
    '\t\t<int name="base-mana">45</int>',
    '\t\t<float name="base-health-regen">0</float>',
    '\t\t<float name="base-mana-regen">0.7</float>',
    `\t\t<string name="name">${name}</string>`,
    '\t</dict>',
    '</array>'
  ].join('\n')
}

const SWORD = `<dict>
	<string name="name">Big Sword</string>
	<string name="id">kn_sword</string>
	<int name="starting-level">1</int>
	<dict name="skill">
		<string name="class">Skills::PlayerSkillDirectional</string>
		<int name="cooldown">840</int>
		<dict name="binds">
			<int name="sword-dmg">18</int>
		</dict>
	</dict>
	<array name="modifier-skills">
		<dict>
			<string name="name">Big Sword Damage 1</string>
			<string name="id">kn_sword_dmg</string>
			<string name="category">off1</string>
			<int name="cost">600</int>
			<int name="lvl">1</int>
			<dict name="skill">
				<dict name="binds">
					<int name="sword-dmg">25</int>
				</dict>
			</dict>
			<array name="upgrades">
				<dict>
					<string name="name">Big Sword Damage 2</string>
					<string name="category">off2</string>
					<int name="cost">1600</int>
					<int name="lvl">2</int>
					<dict name="binds">
						<int name="sword-dmg">32</int>
					</dict>
				</dict>
			</array>
		</dict>
	</array>
</dict>`

const ARMOR = `<dict>
	<string name="name">Armor</string>
	<string name="id">kn_misc_armor</string>
	<int name="starting-level">1</int>
	<dict name="skill">
		<string name="class">Skills::PassiveSkill</string>
		<dict name="binds">
			<int name="player-armor-set">2</int>
		</dict>
	</dict>
	<array name="modifier-skills">
		<dict>
			<string name="name">Armor 1</string>
			<string name="id">kn_misc_armor_up</string>
			<string name="category">def1</string>
			<int name="cost">600</int>
			<int name="lvl">1</int>
			<dict name="skill">
				<dict name="binds">
					<int name="player-armor-set">4</int>
				</dict>
			</dict>
		</dict>
	</array>
</dict>`

/** A made-up mod: one class, a sword of its own, an armor file, and AE's melee speed. */
export function mod(id: string, classId: string, name: string, armorPath: string): ClassModSnapshot {
  const swordPath = `players/${classId}/skills/kn_sword.sval`
  const file = `players/classes_${classId}.sval`
  const text = classesFile(classId, name, [swordPath, armorPath, MELEE_SPEED])
  const names = parseClassNames(text)
  return {
    id,
    label: name,
    origin: 'folder',
    classes: parseClasses(text).map((c) => ({ ...c, file, name: names.get(c.id) })),
    skills: [parseSkillFile(swordPath, SWORD), parseSkillFile(armorPath, ARMOR)],
    files: [],
    replaces: []
  }
}

// two mods that both ship a `kn_misc_armor.sval`, at their own paths
export const ALPHA = mod('alpha', 'knight', 'Knight', 'players/knight/skills/kn_misc_armor.sval')
export const BETA = mod('beta', 'rogue', 'Rogue', 'players/rogue/skills/kn_misc_armor.sval')
