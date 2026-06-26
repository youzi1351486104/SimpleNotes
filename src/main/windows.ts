import { app, BrowserWindow, screen } from 'electron';
import { join } from 'node:path';
import type { FloatingDockedEdge, FloatingExpandedSize, FloatingIconPosition, FloatingMode } from '../shared/types';
import { appIconPath } from './appIcon';
import {
  clampFloatingPosition,
  collapsedFloatingBounds,
  collapsedFloatingSize,
  defaultFloatingExpandedSize,
  dockedEdgeForBounds,
  dockedEdgeForPosition,
  dockedFloatingSize,
  thinDockedBounds,
  type FloatingBounds,
  visibleExpandedBounds
} from './floatingGeometry';

const isDev = !app.isPackaged;

type WindowManagerOptions = {
  floatingIconPosition?: FloatingIconPosition | null;
  floatingExpandedSize?: FloatingExpandedSize;
  onFloatingPositionChanged?: (position: FloatingIconPosition) => void | Promise<void>;
  onFloatingExpandedSizeChanged?: (size: FloatingExpandedSize) => void | Promise<void>;
};

type CollapsedRestoreState = {
  bounds: FloatingBounds;
  edge: FloatingDockedEdge | null;
};

export class WindowManager {
  private floating: BrowserWindow | null = null;
  private main: BrowserWindow | null = null;
  private settings: BrowserWindow | null = null;
  private trash: BrowserWindow | null = null;
  private floatingMode: FloatingMode = 'editor';
  private floatingExpandedSize: FloatingExpandedSize;
  private floatingDockedEdge: FloatingDockedEdge | null = null;
  private floatingEscapeEdge: FloatingDockedEdge | null = null;
  private collapsedRestoreState: CollapsedRestoreState | null = null;
  private floatingHiddenByShortcut = false;
  private collapsed = true;

  constructor(private readonly options: WindowManagerOptions = {}) {
    this.floatingExpandedSize = options.floatingExpandedSize ?? defaultFloatingExpandedSize;
  }

  private load(win: BrowserWindow, route: string): void {
    if (isDev && process.env.ELECTRON_RENDERER_URL) {
      void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}#${route}`);
    } else {
      void win.loadFile(join(__dirname, '../renderer/index.html'), { hash: route });
    }
  }

  createFloating(): BrowserWindow {
    if (this.floating && !this.floating.isDestroyed()) return this.floating;

    const display = this.workArea();
    const initialDockedEdge = dockedEdgeForPosition(this.options.floatingIconPosition, display);
    const initialSize = initialDockedEdge ? dockedFloatingSize(initialDockedEdge) : { width: collapsedFloatingSize, height: collapsedFloatingSize };
    const position = clampFloatingPosition(this.options.floatingIconPosition, display, initialSize.width, initialSize.height);
    this.floatingDockedEdge = initialDockedEdge;
    this.floating = new BrowserWindow({
      x: position?.x ?? display.x + display.width - 96,
      y: position?.y ?? display.y + display.height - 96,
      width: initialSize.width,
      height: initialSize.height,
      icon: appIconPath(),
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false
      }
    });

    this.floating.setAlwaysOnTop(true, 'screen-saver');
    this.floating.setBackgroundColor('#00000000');
    this.floating.webContents.on('did-finish-load', () => this.sendFloatingDockedIconState());
    this.load(this.floating, '/floating');
    this.sendFloatingDockedIconState();
    this.floating.on('blur', () => {
      this.floating?.webContents.send('floating:blurred');
    });
    this.floating.on('resize', () => {
      if (this.collapsed || !this.floating || this.floating.isDestroyed()) return;
      this.persistFloatingExpandedSize(this.floating.getBounds());
    });
    return this.floating;
  }

  openMain(): void {
    if (!this.main || this.main.isDestroyed()) {
      this.main = new BrowserWindow({
        width: 1000,
        height: 680,
        minWidth: 760,
        minHeight: 520,
        icon: appIconPath(),
        autoHideMenuBar: true,
        show: false,
        webPreferences: {
          preload: join(__dirname, '../preload/index.js'),
          contextIsolation: true,
          nodeIntegration: false
        }
      });
      this.main.setMenuBarVisibility(false);
      this.main.on('minimize', () => this.collapseFloating());
      this.main.on('closed', () => {
        this.main = null;
        this.collapseFloating();
      });
      this.load(this.main, '/main');
    }
    this.main.show();
    this.main.focus();
    this.hideFloating();
  }

  openSettings(): void {
    if (!this.settings || this.settings.isDestroyed()) {
      this.settings = new BrowserWindow({
        width: 560,
        height: 520,
        resizable: false,
        icon: appIconPath(),
        autoHideMenuBar: true,
        show: false,
        webPreferences: {
          preload: join(__dirname, '../preload/index.js'),
          contextIsolation: true,
          nodeIntegration: false
        }
      });
      this.settings.setMenuBarVisibility(false);
      this.load(this.settings, '/settings');
    }
    this.settings.show();
    this.settings.focus();
  }

  openTrash(): void {
    this.openMain();
    this.main?.webContents.send('route', '/trash');
  }

  showFloating(): void {
    const win = this.createFloating();
    this.floatingHiddenByShortcut = false;
    win.showInactive();
  }

  hideFloating(): void {
    this.floating?.hide();
  }

  collapseFloating(): void {
    const win = this.createFloating();
    const restoreState = this.collapsedRestoreState;
    if (!this.collapsed) {
      const bounds = win.getBounds();
      this.persistFloatingExpandedSize(bounds);
    }
    this.collapsed = true;
    this.floatingEscapeEdge = null;
    this.collapsedRestoreState = null;
    if (restoreState) {
      win.setBounds(restoreState.bounds);
      this.setFloatingDockedEdge(restoreState.edge);
      void this.options.onFloatingPositionChanged?.({ x: restoreState.bounds.x, y: restoreState.bounds.y });
    } else {
      this.setFloatingDockedEdge(null);
      win.setSize(collapsedFloatingSize, collapsedFloatingSize);
    }
    this.sendFloatingDockedIconState();
    win.webContents.send('floating:setCollapsed', true);
    if (!this.floatingHiddenByShortcut) win.showInactive();
  }

  expandFloating(): void {
    const win = this.createFloating();
    const bounds = win.getBounds();
    const nextBounds = visibleExpandedBounds(bounds, this.floatingExpandedSize, this.workArea());
    if (this.collapsed) {
      this.collapsedRestoreState = {
        bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
        edge: this.floatingDockedEdge
      };
    }
    this.floatingHiddenByShortcut = false;
    this.collapsed = false;
    this.floatingEscapeEdge = null;
    this.setFloatingDockedEdge(null);
    win.setBounds(nextBounds);
    win.webContents.send('floating:setCollapsed', false);
    win.webContents.send('floating:setMode', this.floatingMode);
    win.show();
    win.focus();
  }

  moveFloating(deltaX: number, deltaY: number): void {
    const win = this.createFloating();
    const bounds = win.getBounds();
    if (this.collapsed) {
      const next = collapsedFloatingBounds({
        bounds,
        deltaX,
        deltaY,
        display: this.workArea(),
        dockedEdge: this.floatingDockedEdge,
        escapeEdge: this.floatingEscapeEdge
      });
      this.floatingEscapeEdge = next.escapeEdge;
      win.setBounds(next.bounds);
      this.setFloatingDockedEdge(null);
      void this.options.onFloatingPositionChanged?.({ x: next.bounds.x, y: next.bounds.y });
      return;
    }

    const nextPosition = clampFloatingPosition(
      {
        x: Math.round(bounds.x + deltaX),
        y: Math.round(bounds.y + deltaY)
      },
      this.workArea(),
      bounds.width,
      bounds.height
    );
    if (!nextPosition) return;

    this.collapsedRestoreState = null;
    win.setBounds({
      ...bounds,
      ...nextPosition
    });
    void this.options.onFloatingPositionChanged?.(nextPosition);
  }

  finishFloatingMove(): void {
    const win = this.createFloating();
    if (!this.collapsed) return;

    this.floatingEscapeEdge = null;
    const bounds = win.getBounds();
    const display = this.workArea();
    const dockedEdge = dockedEdgeForBounds(bounds, display, collapsedFloatingSize, collapsedFloatingSize);
    if (!dockedEdge) {
      const nextPosition = clampFloatingPosition({ x: bounds.x, y: bounds.y }, display, collapsedFloatingSize, collapsedFloatingSize);
      if (!nextPosition) return;
      const nextBounds = { ...bounds, ...nextPosition, width: collapsedFloatingSize, height: collapsedFloatingSize };
      win.setBounds(nextBounds);
      this.setFloatingDockedEdge(null);
      void this.options.onFloatingPositionChanged?.(nextPosition);
      return;
    }

    const nextBounds = thinDockedBounds(dockedEdge, bounds, display);
    win.setBounds(nextBounds);
    this.setFloatingDockedEdge(dockedEdge);
    void this.options.onFloatingPositionChanged?.({ x: nextBounds.x, y: nextBounds.y });
  }

  toggleFloatingFromShortcut(): void {
    const win = this.createFloating();
    if (win.isVisible()) {
      this.floatingHiddenByShortcut = true;
      win.hide();
      return;
    }
    this.floatingHiddenByShortcut = false;
    if (this.collapsed) {
      this.sendFloatingDockedIconState();
      win.showInactive();
      return;
    }
    this.collapseFloating();
  }

  broadcast(channel: string, payload: unknown): void {
    for (const win of [this.floating, this.main, this.settings, this.trash]) {
      if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
    }
  }

  private workArea(): FloatingBounds {
    return screen.getPrimaryDisplay().workArea;
  }

  private persistFloatingExpandedSize(bounds: { width: number; height: number }): void {
    const nextSize = { width: Math.round(bounds.width), height: Math.round(bounds.height) };
    if (nextSize.width === this.floatingExpandedSize.width && nextSize.height === this.floatingExpandedSize.height) return;

    this.floatingExpandedSize = nextSize;
    void this.options.onFloatingExpandedSizeChanged?.(nextSize);
  }

  private setFloatingDockedEdge(edge: FloatingDockedEdge | null): void {
    if (this.floatingDockedEdge === edge) return;
    this.floatingDockedEdge = edge;
    this.sendFloatingDockedIconState();
  }

  private sendFloatingDockedIconState(): void {
    this.floating?.webContents.send('floating:setDockedIcon', this.floatingDockedEdge);
  }
}
