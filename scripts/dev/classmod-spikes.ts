// Dev tool: install the class-mod spike scenarios (docs/discovery/class-mods.md) into the
// local AE. Each is a default campaign that carries whole workshop class mods in its own
// pack, to see whether AE offers a class only the scenario has.
//
//   node scripts/run-ts.mjs scripts/dev/classmod-spikes.ts [--remove]
//
//   dungeon_11300001  Dragonslayer, read from the workshop pack (`class-dragonslayer.bin`,
//                     textures as the pack compiled them). base-health 100 → 150, and its
//                     own copy of shared_speed_melee with move speed 1.2 → 1.5, its class
//                     line repointed at the copy.
//   dungeon_11300002  Dragonslayer, Druid and Sam, read from unpacked folders (every file
//                     plain; --mods <dir>, default <AE>/mods). Their .tif sheets are compiled
//                     into AE's packed form (layeredTif.ts compileRawTif): shipped raw, they
//                     drew nothing. Dragonslayer base-health 150 again.
//
// Keep unpacked copies OUTSIDE <AE>/mods when the workshop ones are subscribed too: AE loads
// both folders, so every class mod shows twice in the modifiers.
//
// Play both with the class mods UNTICKED in the campaign's modifiers, then 001 again with
// Dragonslayer ticked. --remove deletes the .h1c files again.
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { defaultParameters, generateDungeon } from '../../src/generator'
import type { DungeonResult, GeneratedFile } from '../../src/generator'
import { installScenario } from '../../src/main/packer'
import { folderSource, packSource } from '../../src/main/custom/binSource'
import type { BinSource } from '../../src/main/custom/binSource'
import { stockSource } from '../../src/main/stockAssets'
import { compileRawTif } from '../../src/main/custom/layeredTif'

const AE = process.env.HWAE_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch Anniversary Edition'
const WORKSHOP = join(AE, '..', '..', 'workshop', 'content', '1905530')
const SEEDS = [11300001, 11300002]
const modsAt = process.argv.indexOf('--mods')
const MODS = modsAt >= 0 ? process.argv[modsAt + 1] : join(AE, 'mods')

if (process.argv.includes('--remove')) {
  for (const seed of SEEDS) {
    const p = join(AE, 'scenarios', `dungeon_${seed}.h1c`)
    if (existsSync(p)) {
      rmSync(p)
      console.log(`removed ${p}`)
    }
  }
  process.exit(0)
}

/** What a scenario carries of a mod: every file but its info, test levels and packs. */
const bundled = (path: string): boolean => path !== 'info.xml' && !path.startsWith('levels/') && !path.endsWith('.h1c')

function modFiles(source: BinSource, edit: (path: string, text: string) => string = (_, t) => t): GeneratedFile[] {
  const out: GeneratedFile[] = []
  for (const path of source.list()) {
    if (!bundled(path)) continue
    const f = source.read(path)!
    if (f.flag === 1 && /\.(sval|unit|inc|effect|xml|as)$/.test(path)) {
      out.push({ path, content: edit(path, Buffer.from(f.data).toString('utf8')) })
      continue
    }
    let data = f.data
    let flag = f.flag
    if (flag === 1 && path.endsWith('.tif')) {
      const packed = compileRawTif(f.data)
      if (packed === null) throw new Error(`${source.label}/${path}: not a sheet AE's packer would take`)
      data = packed
      flag = 3
    }
    const g: GeneratedFile = { path, content: Buffer.from(data).toString('base64'), encoding: 'base64' }
    if (flag === 3) g.packFlag = 3
    out.push(g)
  }
  return out
}

function replaceOnce(text: string, find: string, put: string, where: string): string {
  if (!text.includes(find)) throw new Error(`${where}: "${find}" not found`)
  return text.replace(find, put)
}

const DRAGONSLAYER_CLASSES = 'players/classes_dragonslayer.sval'
const MELEE_SPEED = 'players/shared/skills/shared_speed_melee.sval'
const MELEE_SPEED_COPY = 'players/shared/skills/shared_speed_melee_dragonslayer.sval'

const health150 = (path: string, text: string): string =>
  path === DRAGONSLAYER_CLASSES ? replaceOnce(text, '<int name="base-health">100</int>', '<int name="base-health">150</int>', path) : text

async function install(seed: number, extra: GeneratedFile[], what: string): Promise<void> {
  const gen = generateDungeon(defaultParameters(), seed)
  if (!gen.ok) throw new Error(`${seed}: ${gen.errors.join('; ')}`)
  const r = gen as DungeonResult
  const result = await installScenario(AE, r.campaignName, [...r.files, ...extra], false, r.assetOverrides)
  if (!result.ok) throw new Error(`${r.campaignName}: ${result.message}`)
  console.log(`${r.campaignName}: ${result.message} (${what}, ${extra.length} mod files)`)
}

// 001: Dragonslayer from the workshop pack, health 150, its own melee speed 1.5
{
  const pack = packSource(join(WORKSHOP, '3020516788', 'class-dragonslayer.bin'), 'HW1R')
  if (pack === null) throw new Error('class-dragonslayer.bin not found; subscribe to it on the workshop')
  const stock = stockSource(AE)?.read(MELEE_SPEED)
  if (stock === null || stock === undefined) throw new Error(`${MELEE_SPEED} not readable from the install`)
  const files = modFiles(pack, (path, text) =>
    path === DRAGONSLAYER_CLASSES
      ? replaceOnce(health150(path, text), `<string>${MELEE_SPEED}</string>`, `<string>${MELEE_SPEED_COPY}</string>`, path)
      : text
  )
  files.push({
    path: MELEE_SPEED_COPY,
    content: replaceOnce(stock, '<float name="movespeed-mul">1.2</float>', '<float name="movespeed-mul">1.5</float>', MELEE_SPEED)
  })
  await install(SEEDS[0], files, 'Dragonslayer from the workshop pack')
}

// 002: all three from the unpacked folders
{
  const files: GeneratedFile[] = []
  for (const dir of ['class-dragonslayer', 'class-druid', 'sam']) {
    const at = join(MODS, dir)
    if (!existsSync(at)) throw new Error(`${at} not found`)
    files.push(...modFiles(folderSource(at), health150))
  }
  await install(SEEDS[1], files, `Dragonslayer, Druid and Sam from ${MODS}`)
}
