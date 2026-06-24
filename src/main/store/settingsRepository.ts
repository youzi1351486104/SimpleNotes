import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Settings } from '../../shared/types';
import { dataDirForParent, settingsPath } from './paths';

export function defaultSettings(dataDir: string): Settings {
  return {
    dataDir,
    autoStart: false,
    summonShortcut: 'Ctrl+Alt+J',
    mainWindowShortcut: null,
    collapseDelayMs: 1000,
    windowOpacity: 1,
    iconOpacity: 0.55,
    floatingIconPosition: null,
    floatingExpandedSize: { width: 420, height: 300 },
    showFloatingIconOnStart: true,
    markdownPreview: 'split'
  };
}

export class SettingsRepository {
  constructor(private readonly dataDir: string) {}

  async load(): Promise<Settings> {
    const defaults = defaultSettings(this.dataDir);
    const file = settingsPath(this.dataDir);
    if (!existsSync(file)) return defaults;
    const saved = JSON.parse(await readFile(file, 'utf8')) as Partial<Settings>;
    return { ...defaults, ...saved, dataDir: saved.dataDir ?? defaults.dataDir };
  }

  async save(settings: Settings): Promise<Settings> {
    const file = settingsPath(this.dataDir);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(settings, null, 2), 'utf8');
    return settings;
  }

  async update(patch: Partial<Settings>): Promise<Settings> {
    const current = await this.load();
    return this.save({ ...current, ...patch });
  }
}

export function defaultDataDir(documentsPath: string): string {
  return dataDirForParent(documentsPath);
}
