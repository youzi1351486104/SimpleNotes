import { dialog, ipcMain } from 'electron';
import { mkdir } from 'node:fs/promises';
import type { DraftCreateInput, DraftId, DraftTitleSource, DraftUpdateInput, Settings } from '../shared/types';
import { setAutoStart } from './autoStart';
import type { AppLogWriter } from './appLogger';
import type { MarkdownRepository } from './store/markdownRepository';
import type { SettingsRepository } from './store/settingsRepository';
import { dataDirForParent, draftsDir, trashDir } from './store/paths';

export type WindowCommands = {
  openMain: () => void;
  openSettings: () => void;
  openTrash: () => void;
  hideFloating: () => void;
  collapseFloating: () => void;
  expandFloating: () => void;
  openFloatingContextMenu: () => void;
  moveFloating: (deltaX: number, deltaY: number) => void;
  finishFloatingMove: () => void;
  broadcast?: (channel: string, payload: unknown) => void;
};

export function registerIpcHandlers(
  drafts: MarkdownRepository,
  settings: SettingsRepository,
  windows: WindowCommands,
  afterSettingsChanged?: () => Promise<void>,
  logger?: AppLogWriter
): void {
  const broadcastDraftsChanged = (source: string) => {
    windows.broadcast?.('drafts:changed', { source });
  };

  const summarizeArg = (arg: unknown): unknown => {
    if (!arg || typeof arg !== 'object') return arg;
    if (Array.isArray(arg)) return arg.map(summarizeArg);
    return Object.fromEntries(
      Object.entries(arg as Record<string, unknown>).map(([key, value]) => [
        key,
        key.toLowerCase().includes('content') ? '[redacted]' : summarizeArg(value)
      ])
    );
  };

  const handle = (channel: string, handler: (...args: any[]) => unknown): void => {
    ipcMain.handle(channel, async (...args: unknown[]) => {
      try {
        return await handler(...args);
      } catch (error) {
        await logger?.error('ipc-handler-error', { channel, args: args.slice(1).map(summarizeArg) }, error);
        throw error;
      }
    });
  };

  handle('drafts:list', () => drafts.listDrafts());
  handle('drafts:get', (_event, id: DraftId) => drafts.getDraft(id));
  handle('drafts:create', async (_event, input: DraftCreateInput) => {
    const draft = await drafts.createDraft(input);
    broadcastDraftsChanged('drafts:create');
    return draft;
  });
  handle('drafts:update', async (_event, input: DraftUpdateInput) => {
    const draft = await drafts.updateDraft(input);
    broadcastDraftsChanged('drafts:update');
    return draft;
  });
  handle('drafts:rename', async (_event, id: DraftId, title: string, titleSource?: DraftTitleSource) => {
    const draft = await drafts.renameDraft(id, title, titleSource);
    broadcastDraftsChanged('drafts:rename');
    return draft;
  });
  handle('drafts:setPinned', async (_event, id: DraftId, pinned: boolean) => {
    const draft = await drafts.setPinned(id, pinned);
    broadcastDraftsChanged('drafts:setPinned');
    return draft;
  });
  handle('drafts:moveToTrash', async (_event, id: DraftId) => {
    const draft = await drafts.moveToTrash(id);
    broadcastDraftsChanged('drafts:moveToTrash');
    return draft;
  });

  handle('trash:list', () => drafts.listTrash());
  handle('trash:get', (_event, id: DraftId) => drafts.getTrashDraft(id));
  handle('trash:restore', async (_event, id: DraftId) => {
    const draft = await drafts.restoreFromTrash(id);
    broadcastDraftsChanged('trash:restore');
    return draft;
  });
  handle('trash:deleteForever', async (_event, id: DraftId) => {
    await drafts.deleteForever(id);
    broadcastDraftsChanged('trash:deleteForever');
  });
  handle('trash:clear', async () => {
    await drafts.clearTrash();
    broadcastDraftsChanged('trash:clear');
  });

  handle('settings:load', () => settings.load());
  handle('settings:update', async (_event, patch: Partial<Settings>) => {
    const saved = await settings.update(patch);
    if (Object.prototype.hasOwnProperty.call(patch, 'autoStart')) setAutoStart(saved.autoStart);
    windows.broadcast?.('settings:changed', saved);
    await afterSettingsChanged?.();
    return saved;
  });
  handle('settings:chooseDataDir', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择保存位置',
      properties: ['openDirectory']
    });
    if (result.canceled || !result.filePaths[0]) return settings.load();

    const dataDir = dataDirForParent(result.filePaths[0]);
    await Promise.all([mkdir(draftsDir(dataDir), { recursive: true }), mkdir(trashDir(dataDir), { recursive: true })]);
    const saved = await settings.update({ dataDir });
    windows.broadcast?.('settings:changed', saved);
    await afterSettingsChanged?.();
    return saved;
  });

  handle('windows:openMain', () => windows.openMain());
  handle('windows:openSettings', () => windows.openSettings());
  handle('windows:openTrash', () => windows.openTrash());
  handle('windows:hideFloating', () => windows.hideFloating());
  handle('windows:collapseFloating', () => windows.collapseFloating());
  handle('windows:expandFloating', () => windows.expandFloating());
  handle('windows:openFloatingContextMenu', () => windows.openFloatingContextMenu());
  handle('windows:moveFloating', (_event, deltaX: number, deltaY: number) => windows.moveFloating(deltaX, deltaY));
  handle('windows:finishFloatingMove', () => windows.finishFloatingMove());
}
