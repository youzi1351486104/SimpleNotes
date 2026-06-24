import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type {
  Draft,
  DraftCreateInput,
  DraftId,
  DraftMeta,
  DraftTitleSource,
  DraftUpdateInput,
  FloatingDockedEdge,
  Settings
} from '../shared/types';

const api = {
  drafts: {
    list: (): Promise<DraftMeta[]> => ipcRenderer.invoke('drafts:list'),
    get: (id: DraftId): Promise<Draft> => ipcRenderer.invoke('drafts:get', id),
    create: (input?: DraftCreateInput): Promise<Draft> => ipcRenderer.invoke('drafts:create', input ?? {}),
    update: (input: DraftUpdateInput): Promise<Draft> => ipcRenderer.invoke('drafts:update', input),
    rename: (id: DraftId, title: string, titleSource?: DraftTitleSource): Promise<DraftMeta> =>
      ipcRenderer.invoke('drafts:rename', id, title, titleSource),
    setPinned: (id: DraftId, pinned: boolean): Promise<DraftMeta> => ipcRenderer.invoke('drafts:setPinned', id, pinned),
    moveToTrash: (id: DraftId): Promise<DraftMeta> => ipcRenderer.invoke('drafts:moveToTrash', id)
  },
  trash: {
    list: (): Promise<DraftMeta[]> => ipcRenderer.invoke('trash:list'),
    get: (id: DraftId): Promise<Draft> => ipcRenderer.invoke('trash:get', id),
    restore: (id: DraftId): Promise<DraftMeta> => ipcRenderer.invoke('trash:restore', id),
    deleteForever: (id: DraftId): Promise<void> => ipcRenderer.invoke('trash:deleteForever', id),
    clear: (): Promise<void> => ipcRenderer.invoke('trash:clear')
  },
  settings: {
    load: (): Promise<Settings> => ipcRenderer.invoke('settings:load'),
    update: (patch: Partial<Settings>): Promise<Settings> => ipcRenderer.invoke('settings:update', patch),
    chooseDataDir: (): Promise<Settings> => ipcRenderer.invoke('settings:chooseDataDir')
  },
  windows: {
    openMain: (): Promise<void> => ipcRenderer.invoke('windows:openMain'),
    openSettings: (): Promise<void> => ipcRenderer.invoke('windows:openSettings'),
    openTrash: (): Promise<void> => ipcRenderer.invoke('windows:openTrash'),
    hideFloating: (): Promise<void> => ipcRenderer.invoke('windows:hideFloating'),
    collapseFloating: (): Promise<void> => ipcRenderer.invoke('windows:collapseFloating'),
    expandFloating: (): Promise<void> => ipcRenderer.invoke('windows:expandFloating'),
    openFloatingContextMenu: (): Promise<void> => ipcRenderer.invoke('windows:openFloatingContextMenu'),
    moveFloating: (deltaX: number, deltaY: number): Promise<void> => ipcRenderer.invoke('windows:moveFloating', deltaX, deltaY),
    finishFloatingMove: (): Promise<void> => ipcRenderer.invoke('windows:finishFloatingMove')
  },
  events: {
    onRouteChange: (callback: (route: string) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, route: string) => callback(route);
      ipcRenderer.on('route', listener);
      return () => ipcRenderer.removeListener('route', listener);
    },
    onFilesChanged: (callback: (event: { type: 'drafts' | 'trash'; fileName: string }) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, payload: { type: 'drafts' | 'trash'; fileName: string }) => callback(payload);
      ipcRenderer.on('files:changed', listener);
      return () => ipcRenderer.removeListener('files:changed', listener);
    },
    onDraftsChanged: (callback: (event: { source: string }) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, payload: { source: string }) => callback(payload);
      ipcRenderer.on('drafts:changed', listener);
      return () => ipcRenderer.removeListener('drafts:changed', listener);
    },
    onFloatingCollapsed: (callback: (collapsed: boolean) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, collapsed: boolean) => callback(collapsed);
      ipcRenderer.on('floating:setCollapsed', listener);
      return () => ipcRenderer.removeListener('floating:setCollapsed', listener);
    },
    onFloatingMode: (callback: (mode: 'editor' | 'list') => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, mode: 'editor' | 'list') => callback(mode);
      ipcRenderer.on('floating:setMode', listener);
      return () => ipcRenderer.removeListener('floating:setMode', listener);
    },
    onFloatingDockedIcon: (callback: (edge: FloatingDockedEdge | null) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, edge: FloatingDockedEdge | null) => callback(edge);
      ipcRenderer.on('floating:setDockedIcon', listener);
      return () => ipcRenderer.removeListener('floating:setDockedIcon', listener);
    },
    onSettingsChanged: (callback: (settings: Settings) => void): (() => void) => {
      const listener = (_event: IpcRendererEvent, settings: Settings) => callback(settings);
      ipcRenderer.on('settings:changed', listener);
      return () => ipcRenderer.removeListener('settings:changed', listener);
    }
  }
};

contextBridge.exposeInMainWorld('jianji', api);

export type JianjiApi = typeof api;
