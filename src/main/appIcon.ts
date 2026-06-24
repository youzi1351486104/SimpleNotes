import { app } from 'electron';
import { join } from 'node:path';

function resourcesRoot(): string {
  return app.isPackaged ? join(process.resourcesPath, 'resources') : join(__dirname, '../../resources');
}

export function appIconPath(): string {
  return join(resourcesRoot(), 'icon.png');
}

export function appIconIcoPath(): string {
  return join(resourcesRoot(), 'icon.ico');
}
