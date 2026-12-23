import { describe, expect, it } from 'vitest'
import { revalueDescription } from '../src/generator/players/revalue'
import type { DescribedField } from '../src/generator/players/revalue'

const int = (name: string, stock: number, value: number, stockBefore?: number, before?: number): DescribedField => ({
  name,
  type: 'int',
  stock,
  value,
  stockBefore,
  before,
})
const float = (name: string, stock: number, value: number, stockBefore?: number, before?: number): DescribedField => ({
  ...int(name, stock, value, stockBefore, before),
  type: 'float',
})

describe('revalueDescription', () => {
  it("rewrites AE's arguments by name, the tier's own and the one below", () => {
    const text = '.wardmg-udesc?curr-dagger-dmg=9&dagger-dmg=14'
    expect(revalueDescription(text, [int('dagger-dmg', 14, 50, 9, 12)])).toBe('.wardmg-udesc?curr-dagger-dmg=12&dagger-dmg=50')
  })

  it('leaves an unchanged tier alone', () => {
    const text = '.wardmg-udesc?curr-dagger-dmg=9&dagger-dmg=14'
    expect(revalueDescription(text, [int('dagger-dmg', 14, 14, 9, 9)])).toBe(text)
  })

  it('finds an argument named for no field by the value it shows', () => {
    // a percentage: a 0.1 chance is shown as 10
    const text = '.dodge-udesc?curr-chance=5&chance=10'
    expect(revalueDescription(text, [float('dodge-chance', 0.1, 0.15, 0.05, 0.08)])).toBe('.dodge-udesc?curr-chance=8&chance=15')
  })

  it('shows a duration in seconds and a slow as what is left of 1', () => {
    expect(revalueDescription('.stun-udesc?dur=7', [int('stun-duration', 7000, 9000)])).toBe('.stun-udesc?dur=9')
    expect(revalueDescription('.slow-udesc?slow=0.4', [float('speed-mul', 0.6, 0.5)])).toBe('.slow-udesc?slow=0.5')
  })

  it('keeps a rounded number rounded', () => {
    expect(revalueDescription('.regen-udesc?regen=2.8', [float('mana-regen', 2.85, 3.42)])).toBe('.regen-udesc?regen=3.4')
  })

  it('keeps a number that matches more than one field', () => {
    const text = '.x-udesc?a=10'
    expect(revalueDescription(text, [int('b', 10, 20), int('c', 10, 30)])).toBe(text)
  })

  it("rewrites a class mod's literal text, the tier below's number and its own", () => {
    const text = 'Increases bastard sword damage from 48 to 55.'
    expect(revalueDescription(text, [int('sword-dmg', 55, 69, 48, 62)])).toBe('Increases bastard sword damage from 62 to 69.')
  })

  it('leaves literal numbers that belong to no changed field', () => {
    const text = 'Hits 3 enemies for 55 damage.'
    expect(revalueDescription(text, [int('sword-dmg', 55, 69), int('targets', 3, 3)])).toBe('Hits 3 enemies for 69 damage.')
    expect(revalueDescription(text, [int('sword-dmg', 55, 55)])).toBe(text)
  })

  it('reads a tier added past stock: a copy of the last one, with new values', () => {
    // the copy's text is the last stock tier's, so its stock is that tier's
    const text = 'Increases bastard sword damage from 48 to 55.'
    expect(revalueDescription(text, [int('sword-dmg', 55, 76, 48, 69)])).toBe('Increases bastard sword damage from 69 to 76.')
  })

  it('shows a number split across elements as its parts’ total, as HW2’s classes write it', () => {
    // Soul Dagger VI: 19 physical and 19 poison, "Damage: 38"; VII adds 3 to each
    const text = 'Ranks Soul Dagger up. Damage: 38. Cooldown: 0.15s.'
    expect(revalueDescription(text, [int('dagger-dmg', 19, 22, 16, 19), int('dagger-dmg__poison', 19, 22, 16, 19)])).toBe(
      'Ranks Soul Dagger up. Damage: 44. Cooldown: 0.15s.'
    )
    // a part's own number is still its own
    expect(revalueDescription('Deals 19 and poisons for 12.', [int('a-dmg', 19, 22), int('a-dmg__poison', 12, 12)])).toBe('Deals 22 and poisons for 12.')
    // no parts, no total: an unchanged text stays
    expect(revalueDescription('Damage: 38.', [int('a-dmg', 19, 22), int('b-dmg', 19, 22)])).toBe('Damage: 38.')
  })
})
