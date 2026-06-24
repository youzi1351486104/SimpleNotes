import { app, globalShortcut } from 'electron';
import { AppLogger } from './appLogger';
import { registerIpcHandlers } from './ipc';
import { holdTray, releaseTray } from './lifecycle';
import { registerGlobalShortcuts } from './shortcuts';
import type { FSWatcher } from 'node:fs';
import { MarkdownRepository } from './store/markdownRepository';
import { watchDataFiles } from './store/fileWatcher';
import { defaultDataDir, SettingsRepository } from './store/settingsRepository';
import { createTray, showTrayContextMenu } from './tray';
import { WindowManager } from './windows';

const dataWatchers: FSWatcher[] = [];

void app.whenReady().then(async () => {
  const dataDir = defaultDataDir(app.getPath('documents'));
  const settings = new SettingsRepository(dataDir);
  const logger = new AppLogger(dataDir);
  const drafts = new MarkdownRepository(dataDir, async () => (await settings.load()).dataDir);
  const initialSettings = await settings.load();
  const windows = new WindowManager({
    floatingIconPosition: initialSettings.floatingIconPosition,
    floatingExpandedSize: initialSettings.floatingExpandedSize,
    onFloatingPositionChanged: async (floatingIconPosition) => {
      const saved = await settings.update({ floatingIconPosition });
      windows.broadcast('settings:changed', saved);
    },
    onFloatingExpandedSizeChanged: async (floatingExpandedSize) => {
      const saved = await settings.update({ floatingExpandedSize });
      windows.broadcast('settings:changed', saved);
    }
  });
  await drafts.init();
  dataWatchers.push(
    ...watchDataFiles(dataDir, (event) => {
      windows.broadcast('files:changed', event);
    })
  );

  registerIpcHandlers(
    drafts,
    settings,
    {
      openMain: () => windows.openMain(),
      openSettings: () => windows.openSettings(),
      openTrash: () => windows.openTrash(),
      hideFloating: () => windows.hideFloating(),
      collapseFloating: () => windows.collapseFloating(),
      expandFloating: () => windows.expandFloating(),
      openFloatingContextMenu: () => showTrayContextMenu(windows, drafts),
      moveFloating: (deltaX, deltaY) => windows.moveFloating(deltaX, deltaY),
      finishFloatingMove: () => windows.finishFloatingMove(),
      broadcast: (channel, payload) => windows.broadcast(channel, payload)
    },
    () => registerGlobalShortcuts(settings, windows),
    logger
  );

  await registerGlobalShortcuts(settings, windows);
  holdTray(createTray(windows, drafts));
  windows.showFloating();
});

app.on('window-all-closed', () => {
  // Keep 简记 alive as a tray-style app when all windows are closed.
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  for (const watcher of dataWatchers) watcher.close();
  releaseTray();
});
