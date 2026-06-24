import type { Tray } from 'electron';

let trayRef: Tray | null = null;

export function holdTray(tray: Tray): void {
  trayRef = tray;
}

export function releaseTray(): void {
  trayRef = null;
}
