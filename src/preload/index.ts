import { contextBridge, ipcRenderer } from 'electron'
import type { AeFolder, AppSettings, RendererApi } from '../shared/ipc'
import type { DungeonParameters, PlayerTweaks } from '../generator'
import type { LlmChatRequest, LlmProviderId, LlmSettings } from '../shared/llm/types'

const api: RendererApi = {
  getInitialState: () => ipcRenderer.invoke('app:init'),
  generate: (params: DungeonParameters, seed?: number) => ipcRenderer.invoke('dungeon:generate', params, seed),
  cancelGenerate: () => ipcRenderer.invoke('dungeon:cancel'),
  installToHammerwatch: () => ipcRenderer.invoke('dungeon:install'),
  exportFolder: () => ipcRenderer.invoke('dungeon:export-folder'),
  exportZip: () => ipcRenderer.invoke('dungeon:export-zip'),
  openAeFolder: (which: AeFolder) => ipcRenderer.invoke('folder:open', which),
  pickHammerwatchPath: () => ipcRenderer.invoke('settings:pick-path'),
  saveSettings: (settings: AppSettings) => ipcRenderer.invoke('settings:save', settings),
  pickHw2Path: () => ipcRenderer.invoke('custom:pick-hw2-path'),
  setHw2Path: (path: string) => ipcRenderer.invoke('custom:set-hw2-path', path),
  getClassMods: () => ipcRenderer.invoke('custom:class-mods'),
  setClassModEnabled: (id: string, enabled: boolean) => ipcRenderer.invoke('custom:set-class-mod-enabled', id, enabled),
  setClassModClassEnabled: (id: string, enabled: boolean) => ipcRenderer.invoke('custom:set-class-mod-class-enabled', id, enabled),
  addClassModFolder: () => ipcRenderer.invoke('custom:add-class-mod-folder'),
  removeClassModFolder: (path: string) => ipcRenderer.invoke('custom:remove-class-mod-folder', path),
  importParametersTxt: () => ipcRenderer.invoke('params:import'),
  exportParametersTxt: (params: DungeonParameters) => ipcRenderer.invoke('params:export', params),
  importPlayerSettingsTxt: () => ipcRenderer.invoke('playerSettings:import'),
  exportPlayerSettingsTxt: (tweaks: PlayerTweaks) => ipcRenderer.invoke('playerSettings:export', tweaks),
  llmGetConfig: () => ipcRenderer.invoke('llm:get-config'),
  llmSaveConfig: (settings: LlmSettings) => ipcRenderer.invoke('llm:save-config', settings),
  llmSetKey: (provider: LlmProviderId, key: string) => ipcRenderer.invoke('llm:set-key', provider, key),
  llmListModels: (provider: LlmProviderId) => ipcRenderer.invoke('llm:list-models', provider),
  llmChat: (request: LlmChatRequest) => ipcRenderer.invoke('llm:chat', request),
  llmCancel: () => ipcRenderer.invoke('llm:cancel'),
  onLlmProgress: (callback: (chars: number) => void) => {
    const listener = (_event: unknown, chars: number): void => callback(chars)
    ipcRenderer.on('llm:progress', listener)
    return () => {
      ipcRenderer.removeListener('llm:progress', listener)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
