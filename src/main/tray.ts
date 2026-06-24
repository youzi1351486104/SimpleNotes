import { Menu, nativeImage, Tray, type MenuItemConstructorOptions } from 'electron';
import { appIconPath } from './appIcon';
import type { MarkdownRepository } from './store/markdownRepository';
import type { WindowManager } from './windows';

type TrayWindowCommands = Pick<
  WindowManager,
  'toggleFloatingFromShortcut' | 'openMain' | 'expandFloating' | 'openSettings' | 'openTrash'
>;

type TrayDraftCommands = Pick<MarkdownRepository, 'createDraft'>;

function trayImage() {
  return nativeImage.createFromPath(appIconPath());
}

export function createTrayContextMenuTemplate(
  windows: TrayWindowCommands,
  drafts: TrayDraftCommands
): MenuItemConstructorOptions[] {
  return [
    { label: '\u663e\u793a/\u9690\u85cf\u60ac\u6d6e\u56fe\u6807', click: () => windows.toggleFloatingFromShortcut() },
    { label: '\u6253\u5f00\u4e3b\u7a97\u53e3', click: () => windows.openMain() },
    {
      label: '\u65b0\u5efa\u8349\u7a3f',
      click: async () => {
        await drafts.createDraft({ content: '' });
        windows.expandFloating();
      }
    },
    { label: '\u4fdd\u5b58\u5f53\u524d\u8349\u7a3f', click: () => windows.expandFloating() },
    { type: 'separator' },
    { label: '\u8bbe\u7f6e', click: () => windows.openSettings() },
    { label: '\u56de\u6536\u7ad9', click: () => windows.openTrash() },
    { type: 'separator' },
    { label: '\u9000\u51fa\u7b80\u8bb0', click: () => process.exit(0) }
  ];
}

export function createTrayContextMenu(windows: TrayWindowCommands, drafts: TrayDraftCommands): Menu {
  return Menu.buildFromTemplate(createTrayContextMenuTemplate(windows, drafts));
}

export function showTrayContextMenu(windows: TrayWindowCommands, drafts: TrayDraftCommands): void {
  createTrayContextMenu(windows, drafts).popup();
}

export function createTray(windows: WindowManager, drafts: MarkdownRepository): Tray {
  const tray = new Tray(trayImage());
  tray.setToolTip('\u7b80\u8bb0');
  tray.setContextMenu(createTrayContextMenu(windows, drafts));
  tray.on('click', () => windows.toggleFloatingFromShortcut());
  return tray;
}
