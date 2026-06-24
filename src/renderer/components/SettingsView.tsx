import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useSettings } from '../state/settingsStore';

const modifierKeys = new Set(['Control', 'Alt', 'Shift', 'Meta']);

function keyName(key: string): string {
  if (key === ' ') return 'Space';
  if (key.length === 1) return key.toUpperCase();
  return key;
}

function acceleratorFromEvent(event: KeyboardEvent<HTMLInputElement>): string | null {
  if (modifierKeys.has(event.key)) return null;

  const parts: string[] = [];
  if (event.ctrlKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  if (event.metaKey) parts.push('Meta');
  parts.push(keyName(event.key));
  return parts.join('+');
}

export function SettingsView() {
  const { settings, update, chooseDataDir } = useSettings();
  const [recordingShortcut, setRecordingShortcut] = useState(false);
  if (!settings) return <main className="app-shell">加载设置中</main>;

  return (
    <main className="settings-view">
      <section className="settings-panel surface-panel">
        <header className="settings-header">
          <h1>设置</h1>
        </header>
        <label className="settings-field">
          <span>保存位置</span>
          <div className="setting-inline-row">
            <input className="form-control" value={settings.dataDir} readOnly onClick={() => void chooseDataDir()} />
            <button className="app-button" type="button" onClick={() => void chooseDataDir()}>
              选择保存位置
            </button>
          </div>
        </label>
        <label className="settings-field setting-checkbox-row">
          <input type="checkbox" checked={settings.autoStart} onChange={(event) => void update({ autoStart: event.target.checked })} />
          <span>开机自动启动</span>
        </label>
        <label className="settings-field">
          <span>全局唤起快捷键</span>
          <input
            className="form-control"
            value={recordingShortcut ? '请按快捷键' : settings.summonShortcut}
            readOnly
            aria-label="全局唤起快捷键"
            onClick={() => setRecordingShortcut(true)}
            onFocus={() => setRecordingShortcut(true)}
            onBlur={() => setRecordingShortcut(false)}
            onKeyDown={(event) => {
              event.preventDefault();
              const accelerator = acceleratorFromEvent(event);
              if (!accelerator) return;
              setRecordingShortcut(false);
              void update({ summonShortcut: accelerator });
            }}
          />
        </label>
        <label className="settings-field">
          <span>鼠标离开收起延迟</span>
          <input
            className="form-control"
            type="number"
            min="300"
            max="5000"
            value={settings.collapseDelayMs}
            onChange={(event) => void update({ collapseDelayMs: Number(event.target.value) })}
          />
        </label>
        <div className="settings-actions">
          <button className="app-button app-button-primary" onClick={() => window.close()}>
            关闭
          </button>
        </div>
      </section>
    </main>
  );
}
