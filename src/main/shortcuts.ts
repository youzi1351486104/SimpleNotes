import { globalShortcut } from 'electron';
import type { SettingsRepository } from './store/settingsRepository';
import type { WindowManager } from './windows';

export async function registerGlobalShortcuts(settingsRepository: SettingsRepository, windows: WindowManager): Promise<void> {
  globalShortcut.unregisterAll();
  const settings = await settingsRepository.load();

  globalShortcut.register(settings.summonShortcut, () => {
    windows.toggleFloatingFromShortcut();
  });

  if (settings.mainWindowShortcut) {
    globalShortcut.register(settings.mainWindowShortcut, () => {
      windows.openMain();
    });
  }
}
