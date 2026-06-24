import { useCallback, useEffect, useState } from 'react';
import type { Settings } from '../../shared/types';
import { jianji } from '../bridge';

export function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    void jianji.settings.load().then(setSettings);
  }, []);

  useEffect(() => {
    return jianji.events?.onSettingsChanged?.((nextSettings) => setSettings(nextSettings));
  }, []);

  const update = useCallback(async (patch: Partial<Settings>) => {
    const saved = await jianji.settings.update(patch);
    setSettings(saved);
  }, []);

  const chooseDataDir = useCallback(async () => {
    const saved = await jianji.settings.chooseDataDir();
    setSettings(saved);
  }, []);

  return { settings, update, chooseDataDir };
}
