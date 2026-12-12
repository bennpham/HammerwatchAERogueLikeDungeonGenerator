import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { Worker } from 'node:worker_threads'
import generateWorkerPath from './generateWorker?modulePath'
import { existsSync } from 'fs'
import { writeFile, readFile } from 'fs/promises'
import { join } from 'path'
import JSZip from 'jszip'
import {
  defaultParameters,
  describeScenario,
  descriptionFileName,
  downsamplePreview,
  parseParametersTxt,
  parsePlayerSettingsTxt,
  serializeParametersTxt,
  serializePlayerSettingsTxt,
  DungeonError,
  DungeonParameters,
  DungeonResult,
  GeneratedFile,
  PlayerTweaks
} from '../generator'
import { findParametersOverride, loadSettings, saveSettings } from './settings'
import { assetOverrideFiles, installScenario, writeCampaign } from './packer'
import type {
  ActionResult,
  AeFolder,
  AppSettings,
  ImportParamsResult,
  ImportPlayerSettingsResult,
  InitialState
} from '../shared/ipc'
import { isProviderId } from '../shared/llm/providers'
import type { ChatMessage, LlmChatRequest, LlmChatResult, LlmKeyResult, LlmModelsResult, LlmProviderId, LlmSettings } from '../shared/llm/types'
import { cancelChat, chatCompletion, checkBaseUrl, endpointFor, listModels } from './llm/client'
import * as llmStore from './llm/store'
import { detectHw2 } from './custom/hw2/detect'
import { customFiles } from './custom/hw2/files'
import type { ContentSource } from '../generator/custom/sources'
import type { ClassModsState, Hw2Status } from '../shared/ipc'
import { classModsState, withClassTicked, withHw2Loaded } from './custom/classMods/state'
import { classModFiles, withClassModFiles } from './custom/classMods/files'

/** The last successful generation, kept in main so exports don't re-send MBs over IPC. */
let lastResult: DungeonResult | null = null
/** the parameters `lastResult` was generated from, for its description */
let lastParams: DungeonParameters | null = null

/** The generation running now, and how to end it as cancelled. */
let running: { worker: Worker; cancel: () => void } | null = null

const CANCELLED = 'Generation cancelled.'

/**
 * Generate in a worker thread, so the window stays responsive on a big
 * island and Cancel can stop it. A new press cancels one still running.
 */
function generateInWorker(params: DungeonParameters, seed?: number): Promise<DungeonResult | DungeonError> {
  running?.cancel()
  const sources = loadedSources()
  const classMods = classModsNow().loaded
  return new Promise((resolve) => {
    const worker = new Worker(generateWorkerPath, { workerData: { params, seed, sources, classMods } })
    let settled = false
    const settle = (result: DungeonResult | DungeonError) => {
      if (settled) return
      settled = true
      if (running?.worker === worker) running = null
      resolve(result)
    }
    worker.once('message', (result: DungeonResult | DungeonError) => settle(result))
    worker.once('error', (error: Error) => settle({ ok: false, errors: [`Generation failed: ${error.message}`] }))
    worker.once('exit', () => settle({ ok: false, errors: [CANCELLED] }))
    running = {
      worker,
      cancel: () => {
        settle({ ok: false, errors: [CANCELLED] })
        void worker.terminate()
      }
    }
  })
}

/** The Hammerwatch 2 folder's status, or null when none is set. */
function hw2Status(): Hw2Status | null {
  const dir = loadSettings().hw2Path
  return dir === '' ? null : detectHw2(dir)
}

/**
 * The custom sources this run may use (generator/custom/sources.ts): HW2 when
 * its folder is set and usable. Generation only validates against them.
 */
function loadedSources(): ContentSource[] {
  return hw2Status()?.ok === true ? ['hw2'] : []
}

/** The class mods Load custom finds, and the ticked ones' snapshots (custom/classMods). */
function classModsNow(): ClassModsState {
  return classModsState(loadSettings())
}

/** The description text when the setting asks for one, else undefined. */
function descriptionFor(result: DungeonResult): string | undefined {
  if (!loadSettings().writeDescription || lastParams === null) return undefined
  return describeScenario({ ...result, params: lastParams })
}

/** The folders the install panel opens, under the AE install. */
const AE_FOLDERS: Record<AeFolder, string[]> = {
  scenarios: ['scenarios'],
  generated: ['editor', 'generated']
}

function requireResult(): DungeonResult | ActionResult {
  if (lastResult === null) {
    return { ok: false, message: 'Generate a dungeon first.' }
  }
  return lastResult
}

export function registerIpcHandlers(getWindow: () => BrowserWindow | null): void {
  ipcMain.handle('app:init', (): InitialState => {
    const settings = loadSettings()
    const override = findParametersOverride()
    if (override !== null) {
      const parsed = parseParametersTxt(override)
      if (parsed.path !== undefined && settings.hammerwatchPath === '') {
        settings.hammerwatchPath = parsed.path
      }
      if (parsed.cleanupFiles !== undefined) {
        settings.cleanupFiles = parsed.cleanupFiles
      }
      return {
        params: parsed.params,
        settings,
        paramsSource: 'parameters.txt override',
        unknownKeys: parsed.unknownKeys,
        custom: { hw2: hw2Status(), classMods: classModsNow() }
      }
    }
    return {
      params: defaultParameters(),
      settings,
      paramsSource: 'defaults',
      unknownKeys: [],
      custom: { hw2: hw2Status(), classMods: classModsNow() }
    }
  })

  ipcMain.handle('dungeon:generate', async (_event, params: DungeonParameters, seed?: number) => {
    const result = await generateInWorker(params, seed)
    if (result.ok) {
      lastResult = result
      lastParams = params
      // strip the file contents from the renderer payload
      // a big island's preview is shrunk for the window; lastResult keeps the full one
      return { ok: true, seed: result.seed, campaignName: result.campaignName, levels: result.levels.map((l) => downsamplePreview(l)) }
    }
    return result
  })

  ipcMain.handle('dungeon:cancel', (): void => {
    running?.cancel()
  })

  ipcMain.handle('dungeon:install', async (): Promise<ActionResult> => {
    const result = requireResult()
    if (!('files' in result)) return result
    const settings = loadSettings()
    // the Hammerwatch 2 files the campaign uses (Load custom), copied from the user's HW2
    const custom = customFiles(result.customAssets, settings.hw2Path, settings.hammerwatchPath, 'install', result.classMods)
    if (custom.error !== undefined) return { ok: false, message: custom.error }
    // the class mods it carries, whole, from the user's own copies
    const mods = classModFiles(result.classMods, settings.hammerwatchPath, settings.classModFolders, 'install')
    if (mods.error !== undefined) return { ok: false, message: mods.error }
    const files = withClassModFiles(mods.files, [...result.files, ...custom.files])
    const installed = await installScenario(
      settings.hammerwatchPath,
      result.campaignName,
      files.files,
      !settings.cleanupFiles,
      result.assetOverrides,
      descriptionFor(result),
      undefined,
      (path) => mods.read(path) ?? custom.read(path)
    )
    const note = `${custom.note}${mods.note}${files.note}`
    return installed.ok && note !== '' ? { ...installed, message: `${installed.message}${note}` } : installed
  })

  /**
   * An export carries the same patched stock files as an install when the AE
   * folder is set (they are read from it); without it, the player settings
   * and the power-shop fix are left out and the message says so.
   */
  const exportFiles = (result: Pick<DungeonResult, 'files' | 'assetOverrides' | 'customAssets' | 'classMods'>) => {
    const settings = loadSettings()
    const aePath = settings.hammerwatchPath
    const custom = customFiles(result.customAssets, settings.hw2Path, aePath, 'export', result.classMods)
    if (custom.error !== undefined) return { error: custom.error, files: [], note: '' }
    const mods = classModFiles(result.classMods, aePath, settings.classModFolders, 'export')
    if (mods.error !== undefined) return { error: mods.error, files: [], note: '' }
    const own = withClassModFiles(mods.files, [...result.files, ...custom.files])
    if (!aePath) {
      const lost = result.assetOverrides.length > 0 ? ' and the player settings' : ''
      return {
        files: own.files,
        note: ` Set the AE folder to include the power-shop fix${lost}; they are patched from the game's own files.${custom.note}${mods.note}${own.note}`
      }
    }
    const patched = assetOverrideFiles(aePath, result.assetOverrides, (path) => mods.read(path) ?? custom.read(path))
    return {
      files: [...own.files, ...patched.files],
      note: (patched.notes.length > 0 ? ` Note: ${patched.notes.join('; ')}.` : '') + custom.note + mods.note + own.note
    }
  }

  ipcMain.handle('dungeon:export-folder', async (): Promise<ActionResult> => {
    const result = requireResult()
    if (!('files' in result)) return result

    const window = getWindow()
    if (!window) return { ok: false, message: 'No window.' }
    const picked = await dialog.showOpenDialog(window, {
      title: 'Choose where to export the campaign folder',
      properties: ['openDirectory', 'createDirectory']
    })
    if (picked.canceled || picked.filePaths.length === 0) {
      return { ok: false, message: 'Export cancelled.' }
    }

    const targetDir = join(picked.filePaths[0], result.campaignName)
    const exported = exportFiles(result)
    if (exported.error !== undefined) return { ok: false, message: exported.error }
    await writeCampaign(targetDir, exported.files)
    // beside the scenario folder, never in it, so it is never packed
    const description = descriptionFor(result)
    if (description !== undefined) {
      await writeFile(join(picked.filePaths[0], descriptionFileName(result.campaignName)), description, 'utf-8')
    }
    return {
      ok: true,
      message:
        `Exported the scenario folder${description !== undefined ? ` and ${descriptionFileName(result.campaignName)}` : ''}. ` +
        `Copy the folder into <AE>/scenarios/: the game loads it as it is (or use Install, which packs it into a .h1c).` +
        exported.note,
      outputPath: targetDir
    }
  })

  ipcMain.handle('dungeon:export-zip', async (): Promise<ActionResult> => {
    const result = requireResult()
    if (!('files' in result)) return result

    const window = getWindow()
    if (!window) return { ok: false, message: 'No window.' }
    const picked = await dialog.showSaveDialog(window, {
      title: 'Save campaign zip',
      defaultPath: `${result.campaignName}.zip`,
      filters: [{ name: 'Zip archive', extensions: ['zip'] }]
    })
    if (picked.canceled || !picked.filePath) {
      return { ok: false, message: 'Export cancelled.' }
    }

    const zip = new JSZip()
    const exported = exportFiles(result)
    if (exported.error !== undefined) return { ok: false, message: exported.error }
    for (const file of exported.files) {
      zip.file(`${result.campaignName}/${file.path}`, file.content, {
        base64: file.encoding === 'base64'
      })
    }
    // at the zip root, beside the scenario folder
    const description = descriptionFor(result)
    if (description !== undefined) zip.file(descriptionFileName(result.campaignName), description)
    const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
    await writeFile(picked.filePath, buffer)
    const withDescription = description !== undefined ? ` with ${descriptionFileName(result.campaignName)}` : ''
    return { ok: true, message: `Exported campaign zip${withDescription}.${exported.note}`, outputPath: picked.filePath }
  })

  ipcMain.handle('folder:open', async (_event, which: AeFolder): Promise<ActionResult> => {
    if (!Object.prototype.hasOwnProperty.call(AE_FOLDERS, which)) return { ok: false, message: 'Unknown folder.' }
    const aePath = loadSettings().hammerwatchPath
    if (!aePath) return { ok: false, message: 'Set your Hammerwatch Anniversary Edition folder first.' }
    const dir = join(aePath, ...AE_FOLDERS[which])
    if (!existsSync(dir)) {
      return {
        ok: false,
        message:
          which === 'generated'
            ? `${dir} doesn't exist yet. Untick "Delete the scenario source after packing" and install: the scenario's levels are then kept there for hand edits.`
            : `${dir} not found. Check the Hammerwatch Anniversary Edition folder.`
      }
    }
    const error = await shell.openPath(dir)
    return error === '' ? { ok: true, message: `Opened ${dir}`, outputPath: dir } : { ok: false, message: `Could not open ${dir}: ${error}` }
  })

  ipcMain.handle('settings:pick-path', async (): Promise<string | null> => {
    const window = getWindow()
    if (!window) return null
    const picked = await dialog.showOpenDialog(window, {
      title: 'Select your Hammerwatch install folder',
      properties: ['openDirectory']
    })
    if (picked.canceled || picked.filePaths.length === 0) return null
    return picked.filePaths[0]
  })

  ipcMain.handle('settings:save', (_event, settings: AppSettings) => {
    saveSettings(settings)
  })

  // Load custom (experimental): the Hammerwatch 2 folder is kept even when
  // it isn't usable yet, so the dialog can show why
  // loading a Hammerwatch 2 folder ticks all its classes' builds once; after
  // that the ticks are the user's, so unticking them all sticks
  const setHw2 = (dir: string): Hw2Status | null => {
    const status = dir === '' ? null : detectHw2(dir)
    saveSettings(withHw2Loaded(loadSettings(), dir, status?.ok === true))
    return status
  }

  ipcMain.handle('custom:pick-hw2-path', async (): Promise<Hw2Status | null> => {
    const window = getWindow()
    if (!window) return null
    const picked = await dialog.showOpenDialog(window, {
      title: 'Select your Hammerwatch 2 install folder (the one with HW2.exe)',
      properties: ['openDirectory']
    })
    if (picked.canceled || picked.filePaths.length === 0) return null
    return setHw2(picked.filePaths[0])
  })

  ipcMain.handle('custom:set-hw2-path', (_event, dir: unknown): Hw2Status | null => setHw2(typeof dir === 'string' ? dir : ''))

  // Load custom: workshop class mods (custom/classMods). A mod loads once
  // ticked; the folders the user adds are kept even when they hold none yet
  ipcMain.handle('custom:class-mods', (): ClassModsState => classModsNow())

  ipcMain.handle('custom:set-class-mod-enabled', (_event, id: unknown, enabled: unknown): ClassModsState => {
    const settings = loadSettings()
    if (typeof id === 'string') {
      const others = settings.enabledClassMods.filter((m) => m !== id)
      saveSettings({ ...settings, enabledClassMods: enabled === true ? [...others, id] : others })
    }
    return classModsNow()
  })

  // one class of a mod (a Hammerwatch 2 build): its mod follows, so the first
  // class ticked ticks the mod and the last unticked unticks it
  ipcMain.handle('custom:set-class-mod-class-enabled', (_event, id: unknown, enabled: unknown): ClassModsState => {
    if (typeof id === 'string') saveSettings(withClassTicked(loadSettings(), classModsNow().mods, id, enabled === true))
    return classModsNow()
  })

  ipcMain.handle('custom:add-class-mod-folder', async (): Promise<ClassModsState> => {
    const window = getWindow()
    if (window) {
      const picked = await dialog.showOpenDialog(window, {
        title: 'Select an unpacked class mod (the folder with players/classes_<name>.sval), or a folder of them',
        properties: ['openDirectory']
      })
      if (!picked.canceled && picked.filePaths.length > 0) {
        const settings = loadSettings()
        const dir = picked.filePaths[0]
        if (!settings.classModFolders.includes(dir)) saveSettings({ ...settings, classModFolders: [...settings.classModFolders, dir] })
      }
    }
    return classModsNow()
  })

  ipcMain.handle('custom:remove-class-mod-folder', (_event, dir: unknown): ClassModsState => {
    const settings = loadSettings()
    saveSettings({ ...settings, classModFolders: settings.classModFolders.filter((f) => f !== dir) })
    return classModsNow()
  })

  ipcMain.handle('params:import', async (): Promise<ImportParamsResult | null> => {
    const window = getWindow()
    if (!window) return null
    const picked = await dialog.showOpenDialog(window, {
      title: 'Import parameters.txt',
      filters: [{ name: 'Parameters', extensions: ['txt'] }],
      properties: ['openFile']
    })
    if (picked.canceled || picked.filePaths.length === 0) return null

    try {
      const content = await readFile(picked.filePaths[0], 'utf-8')
      const parsed = parseParametersTxt(content)
      return {
        ok: true,
        message: `Imported ${picked.filePaths[0]}`,
        params: parsed.params,
        hammerwatchPath: parsed.path,
        cleanupFiles: parsed.cleanupFiles,
        unknownKeys: parsed.unknownKeys
      }
    } catch (error) {
      return { ok: false, message: `Could not read file: ${(error as Error).message}` }
    }
  })

  ipcMain.handle('params:export', async (_event, params: DungeonParameters): Promise<ActionResult> => {
    const window = getWindow()
    if (!window) return { ok: false, message: 'No window.' }
    const picked = await dialog.showSaveDialog(window, {
      title: 'Export parameters.txt',
      defaultPath: 'parameters.txt',
      filters: [{ name: 'Parameters', extensions: ['txt'] }]
    })
    if (picked.canceled || !picked.filePath) {
      return { ok: false, message: 'Export cancelled.' }
    }

    const settings = loadSettings()
    const content = serializeParametersTxt(params, settings.hammerwatchPath || undefined, settings.cleanupFiles)
    await writeFile(picked.filePath, content, 'utf-8')
    return { ok: true, message: 'Exported parameters.txt.', outputPath: picked.filePath }
  })

  // playersettings.txt — the Player tab on its own. The payload is the sparse
  // override record, so it stays small however large the campaign is.
  ipcMain.handle('playerSettings:import', async (): Promise<ImportPlayerSettingsResult | null> => {
    const window = getWindow()
    if (!window) return null
    const picked = await dialog.showOpenDialog(window, {
      title: 'Import playersettings.txt',
      filters: [{ name: 'Player settings', extensions: ['txt'] }],
      properties: ['openFile']
    })
    if (picked.canceled || picked.filePaths.length === 0) return null

    try {
      const content = await readFile(picked.filePaths[0], 'utf-8')
      const parsed = parsePlayerSettingsTxt(content)
      return {
        ok: true,
        message: `Imported player settings from ${picked.filePaths[0]}`,
        tweaks: parsed.tweaks,
        unknownKeys: parsed.unknownKeys,
        ignoredKeys: parsed.ignoredKeys
      }
    } catch (error) {
      return { ok: false, message: `Could not read file: ${(error as Error).message}` }
    }
  })

  ipcMain.handle('playerSettings:export', async (_event, tweaks: PlayerTweaks): Promise<ActionResult> => {
    const window = getWindow()
    if (!window) return { ok: false, message: 'No window.' }
    const picked = await dialog.showSaveDialog(window, {
      title: 'Export playersettings.txt',
      defaultPath: 'playersettings.txt',
      filters: [{ name: 'Player settings', extensions: ['txt'] }]
    })
    if (picked.canceled || !picked.filePath) {
      return { ok: false, message: 'Export cancelled.' }
    }

    await writeFile(picked.filePath, serializePlayerSettingsTxt(tweaks), 'utf-8')
    return { ok: true, message: 'Exported playersettings.txt.', outputPath: picked.filePath }
  })

  // AI preset assistant. Handlers return messages, never throw across IPC, and
  // no key value ever leaves main.
  ipcMain.handle('llm:get-config', () => llmStore.loadConfig())

  ipcMain.handle('llm:save-config', (_event, settings: LlmSettings) => llmStore.saveSettings(settings))

  ipcMain.handle('llm:set-key', (_event, provider: LlmProviderId, key: string): LlmKeyResult => {
    if (!isProviderId(provider) || typeof key !== 'string') {
      return { ok: false, message: 'Unknown provider.', config: llmStore.loadConfig() }
    }
    const outcome = llmStore.setKey(provider, key)
    return { ...outcome, config: llmStore.loadConfig() }
  })

  ipcMain.handle('llm:list-models', async (_event, provider: LlmProviderId): Promise<LlmModelsResult> => {
    if (!isProviderId(provider)) return { ok: false, message: 'Unknown provider.' }
    const endpoint = endpointFor(provider, llmStore.loadSettings().customBaseUrl, llmStore.getKey(provider))
    if (provider === 'custom') {
      const problem = checkBaseUrl(endpoint.baseUrl)
      if (problem !== null) return { ok: false, message: problem }
    }
    return listModels(endpoint)
  })

  ipcMain.handle('llm:chat', async (event, request: LlmChatRequest): Promise<LlmChatResult> => {
    if (!isProviderId(request?.provider) || !Array.isArray(request.messages)) {
      return { ok: false, message: 'Malformed chat request.' }
    }
    const messages: ChatMessage[] = request.messages.filter(
      (m) => (m.role === 'system' || m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'
    )
    const endpoint = endpointFor(request.provider, llmStore.loadSettings().customBaseUrl, llmStore.getKey(request.provider))
    if (request.provider === 'custom') {
      const problem = checkBaseUrl(endpoint.baseUrl)
      if (problem !== null) return { ok: false, message: problem }
    }
    return chatCompletion(endpoint, String(request.model ?? ''), messages, (chars) => {
      if (!event.sender.isDestroyed()) event.sender.send('llm:progress', chars)
    })
  })

  ipcMain.handle('llm:cancel', () => {
    cancelChat()
  })
}
