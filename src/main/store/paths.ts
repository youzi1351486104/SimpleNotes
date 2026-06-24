import { join } from 'node:path';

export const INDEX_FILE = 'index.json';
export const SETTINGS_FILE = 'settings.json';
export const DRAFTS_DIR = 'drafts';
export const TRASH_DIR = 'trash';
export const APP_DATA_DIR_NAME = '简记';

export function dataDirForParent(parentDir: string): string {
  return join(parentDir, APP_DATA_DIR_NAME);
}

export function draftsDir(dataDir: string): string {
  return join(dataDir, DRAFTS_DIR);
}

export function trashDir(dataDir: string): string {
  return join(dataDir, TRASH_DIR);
}

export function indexPath(dataDir: string): string {
  return join(dataDir, INDEX_FILE);
}

export function settingsPath(dataDir: string): string {
  return join(dataDir, SETTINGS_FILE);
}
