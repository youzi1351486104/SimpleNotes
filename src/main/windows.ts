import { app, BrowserWindow, screen } from 'electron';
import { join } from 'node:path';
import type { FloatingDockedEdge, FloatingExpandedSize, FloatingIconPosition, FloatingMode } from '../shared/types';
import { appIconPath } from './appIcon';

const isDev = !app.isPackaged;
const defaultFloatingExpandedSize: FloatingExpandedSize = { width: 420, height: 300 };
const collapsedFloatingSize = 72;
const dockedFloatingVerticalSize = { width: 32, height: 72 };
const dockedFloatingHorizontalSize = { width: 72, height: 32 };
const floatingEdgeSnapDistance = 24;

type WindowManagerOptions = {
  floatingIconPosition?: FloatingIconPosition | null;
  floatingExpandedSize?: FloatingExpandedSize;
  onFloatingPositionChanged?: (position: FloatingIconPosition) => void | Promise<void>;
  onFloatingExpandedSizeChanged?: (size: FloatingExpandedSize) => void | Promise<void>;
};

type FloatingBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type CollapsedRestoreState = {
  bounds: FloatingBounds;
  edge: FloatingDockedEdge | null;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function dockedSize(edge: FloatingDockedEdge): { width: number; height: number } {
  return edge === 'left' || edge === 'right' ? dockedFloatingVerticalSize : dockedFloatingHorizontalSize;
}

function isAwayFromEdge(edge: FloatingDockedEdge, deltaX: number, deltaY: number): boolean {
  if (edge === 'left') return deltaX > 0;
  if (edge === 'right') return deltaX < 0;
  if (edge === 'top') return deltaY > 0;
  return deltaY < 0;
}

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

    const display = screen.getPrimaryDisplay().workArea;
    const initialDockedEdge = this.dockedEdgeForPosition(this.options.floatingIconPosition);
    const initialSize = initialDockedEdge ? dockedSize(initialDockedEdge) : { width: collapsedFloatingSize, height: collapsedFloatingSize };
    const position = this.clampFloatingPosition(this.options.floatingIconPosition, initialSize.width, initialSize.height);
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
    win.showInactive();
  }

  expandFloating(): void {
    const win = this.createFloating();
    const bounds = win.getBounds();
    const nextBounds = this.visibleExpandedBounds(bounds);
    if (this.collapsed) {
      this.collapsedRestoreState = {
        bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
        edge: this.floatingDockedEdge
      };
    }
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
      const nextBounds = this.collapsedFloatingBounds(bounds, deltaX, deltaY);
      win.setBounds(nextBounds);
      this.setFloatingDockedEdge(null);
      void this.options.onFloatingPositionChanged?.({ x: nextBounds.x, y: nextBounds.y });
      return;
    }

    const nextPosition = this.clampFloatingPosition(
      {
        x: Math.round(bounds.x + deltaX),
        y: Math.round(bounds.y + deltaY)
      },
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
    const dockedEdge = this.dockedEdgeForBounds(bounds, collapsedFloatingSize, collapsedFloatingSize);
    if (!dockedEdge) {
      const nextPosition = this.clampFloatingPosition({ x: bounds.x, y: bounds.y }, collapsedFloatingSize, collapsedFloatingSize);
      if (!nextPosition) return;
      const nextBounds = { ...bounds, ...nextPosition, width: collapsedFloatingSize, height: collapsedFloatingSize };
      win.setBounds(nextBounds);
      this.setFloatingDockedEdge(null);
      void this.options.onFloatingPositionChanged?.(nextPosition);
      return;
    }

    const nextBounds = this.thinDockedBounds(dockedEdge, bounds);
    win.setBounds(nextBounds);
    this.setFloatingDockedEdge(dockedEdge);
    void this.options.onFloatingPositionChanged?.({ x: nextBounds.x, y: nextBounds.y });
  }

  toggleFloatingFromShortcut(): void {
    const win = this.createFloating();
    if (win.isVisible()) {
      win.hide();
      return;
    }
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

  private clampFloatingPosition(
    position: FloatingIconPosition | null | undefined,
    width: number,
    height: number
  ): FloatingIconPosition | null {
    if (!position) return null;
    const display = screen.getPrimaryDisplay().workArea;
    return {
      x: clamp(Math.round(position.x), display.x, display.x + display.width - width),
      y: clamp(Math.round(position.y), display.y, display.y + display.height - height)
    };
  }

  private persistFloatingExpandedSize(bounds: { width: number; height: number }): void {
    const nextSize = { width: Math.round(bounds.width), height: Math.round(bounds.height) };
    if (nextSize.width === this.floatingExpandedSize.width && nextSize.height === this.floatingExpandedSize.height) return;

    this.floatingExpandedSize = nextSize;
    void this.options.onFloatingExpandedSizeChanged?.(nextSize);
  }

  private visibleExpandedBounds(bounds: { x: number; y: number }): { x: number; y: number; width: number; height: number } {
    const display = screen.getPrimaryDisplay().workArea;
    const width = Math.min(this.floatingExpandedSize.width, display.width);
    const height = Math.min(this.floatingExpandedSize.height, display.height);
    return {
      x: clamp(Math.round(bounds.x), display.x, display.x + display.width - width),
      y: clamp(Math.round(bounds.y), display.y, display.y + display.height - height),
      width,
      height
    };
  }

  private collapsedFloatingBounds(
    bounds: { x: number; y: number; width: number; height: number },
    deltaX: number,
    deltaY: number
  ): { x: number; y: number; width: number; height: number } {
    const normalBounds = this.normalCollapsedBounds(bounds);
    const target = {
      x: Math.round(normalBounds.x + deltaX),
      y: Math.round(normalBounds.y + deltaY)
    };
    const currentDockedEdge = this.floatingDockedEdge ?? this.dockedEdgeForBounds(normalBounds, collapsedFloatingSize, collapsedFloatingSize);
    if (currentDockedEdge && isAwayFromEdge(currentDockedEdge, deltaX, deltaY)) {
      this.floatingEscapeEdge = currentDockedEdge;
    }
    const nearestDockedEdge = this.floatingEscapeEdge
      ? null
      : this.dockedEdgeForBounds(
          { ...target, width: collapsedFloatingSize, height: collapsedFloatingSize },
          collapsedFloatingSize,
          collapsedFloatingSize
        );

    if (!nearestDockedEdge) {
      const nextPosition = this.clampFloatingPosition(target, collapsedFloatingSize, collapsedFloatingSize) ?? target;
      return {
        ...bounds,
        ...nextPosition,
        width: collapsedFloatingSize,
        height: collapsedFloatingSize
      };
    }

    return this.normalDockedBounds(nearestDockedEdge, {
      ...normalBounds,
      ...target,
      width: collapsedFloatingSize,
      height: collapsedFloatingSize
    });
  }

  private normalCollapsedBounds(bounds: { x: number; y: number; width: number; height: number }): {
    x: number;
    y: number;
    width: number;
    height: number;
  } {
    const display = screen.getPrimaryDisplay().workArea;
    const edge = this.floatingDockedEdge ?? this.dockedEdgeForBounds(bounds, bounds.width, bounds.height);
    const next = {
      x: bounds.x,
      y: bounds.y,
      width: collapsedFloatingSize,
      height: collapsedFloatingSize
    };
    if (edge === 'left') next.x = display.x;
    if (edge === 'right') next.x = display.x + display.width - collapsedFloatingSize;
    if (edge === 'top') next.y = display.y;
    if (edge === 'bottom') next.y = display.y + display.height - collapsedFloatingSize;
    next.x = clamp(next.x, display.x, display.x + display.width - collapsedFloatingSize);
    next.y = clamp(next.y, display.y, display.y + display.height - collapsedFloatingSize);
    return next;
  }

  private normalDockedBounds(
    edge: FloatingDockedEdge,
    bounds: { x: number; y: number; width: number; height: number }
  ): { x: number; y: number; width: number; height: number } {
    const display = screen.getPrimaryDisplay().workArea;
    const next = {
      x: clamp(bounds.x, display.x, display.x + display.width - collapsedFloatingSize),
      y: clamp(bounds.y, display.y, display.y + display.height - collapsedFloatingSize),
      width: collapsedFloatingSize,
      height: collapsedFloatingSize
    };
    if (edge === 'left') next.x = display.x;
    if (edge === 'right') next.x = display.x + display.width - collapsedFloatingSize;
    if (edge === 'top') next.y = display.y;
    if (edge === 'bottom') next.y = display.y + display.height - collapsedFloatingSize;
    return next;
  }

  private thinDockedBounds(
    edge: FloatingDockedEdge,
    bounds: { x: number; y: number; width: number; height: number }
  ): { x: number; y: number; width: number; height: number } {
    const display = screen.getPrimaryDisplay().workArea;
    const size = dockedSize(edge);
    const next = {
      x: clamp(bounds.x, display.x, display.x + display.width - size.width),
      y: clamp(bounds.y, display.y, display.y + display.height - size.height),
      width: size.width,
      height: size.height
    };
    if (edge === 'left') next.x = display.x;
    if (edge === 'right') next.x = display.x + display.width - size.width;
    if (edge === 'top') next.y = display.y;
    if (edge === 'bottom') next.y = display.y + display.height - size.height;
    return next;
  }

  private dockedEdgeForPosition(position: FloatingIconPosition | null | undefined): FloatingDockedEdge | null {
    if (!position) return null;
    return this.dockedEdgeForBounds({ ...position, width: collapsedFloatingSize, height: collapsedFloatingSize }, collapsedFloatingSize, collapsedFloatingSize);
  }

  private dockedEdgeForBounds(
    bounds: { x: number; y: number; width: number; height: number },
    width: number,
    height: number,
    ignoredEdge?: FloatingDockedEdge | null
  ): FloatingDockedEdge | null {
    const display = screen.getPrimaryDisplay().workArea;
    const rightDistance = display.x + display.width - (bounds.x + width);
    const bottomDistance = display.y + display.height - (bounds.y + height);
    const edgeDistances = [
      {
        edge: 'left' as const,
        distance: Math.max(0, bounds.x - display.x),
        docked: bounds.x <= display.x + floatingEdgeSnapDistance
      },
      {
        edge: 'top' as const,
        distance: Math.max(0, bounds.y - display.y),
        docked: bounds.y <= display.y + floatingEdgeSnapDistance
      },
      {
        edge: 'right' as const,
        distance: Math.max(0, rightDistance),
        docked: rightDistance <= floatingEdgeSnapDistance
      },
      {
        edge: 'bottom' as const,
        distance: Math.max(0, bottomDistance),
        docked: bottomDistance <= floatingEdgeSnapDistance
      }
    ];
    return (
      edgeDistances
        .filter(({ edge, docked }) => docked && edge !== ignoredEdge)
        .sort((first, second) => first.distance - second.distance)[0]?.edge ?? null
    );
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
