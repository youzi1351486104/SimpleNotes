import { watch, type FSWatcher } from 'node:fs';
import { draftsDir, trashDir } from './paths';

export type FileChangeHandler = (event: { type: 'drafts' | 'trash'; fileName: string }) => void;

export function watchDataFiles(dataDir: string, onChange: FileChangeHandler): FSWatcher[] {
  const watchers: FSWatcher[] = [];
  watchers.push(
    watch(draftsDir(dataDir), (_event, fileName) => {
      if (fileName) onChange({ type: 'drafts', fileName: String(fileName) });
    })
  );
  watchers.push(
    watch(trashDir(dataDir), (_event, fileName) => {
      if (fileName) onChange({ type: 'trash', fileName: String(fileName) });
    })
  );
  return watchers;
}
