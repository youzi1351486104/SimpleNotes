import { useMemo, useState } from 'react';
import { jianji } from '../bridge';
import { useDrafts } from '../state/draftsStore';
import { DraftEditor } from './DraftEditor';
import { DraftList } from './DraftList';

export function MainWindow() {
  const drafts = useDrafts();
  const [query, setQuery] = useState('');

  const filtered = useMemo(
    () => drafts.drafts.filter((draft) => draft.title.toLowerCase().includes(query.toLowerCase())),
    [drafts.drafts, query]
  );

  return (
    <main className="main-window app-workspace">
      <aside className="main-sidebar surface-panel">
        <div className="main-toolbar toolbar-surface">
          <button className="app-button app-button-primary" onClick={() => void drafts.createDraft()}>
            新建
          </button>
          <button className="app-button" onClick={() => void jianji.windows.openTrash()}>
            回收站
          </button>
          <button className="app-button" onClick={() => void jianji.windows.openSettings()}>
            设置
          </button>
        </div>
        <input className="search-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索草稿" />
        <DraftList
          drafts={filtered}
          currentDraftId={drafts.current?.id ?? null}
          onOpen={(id) => void drafts.openDraft(id)}
          onDelete={(id) => void drafts.deleteDraft(id)}
          onTogglePin={(id, pinned) => void drafts.togglePin(id, pinned)}
        />
      </aside>
      <section className="main-editor editor-surface">
        <DraftEditor
          title={drafts.current?.title ?? ''}
          value={drafts.current?.content ?? ''}
          saveState={drafts.saveState}
          disabled={!drafts.current}
          onChange={drafts.updateContent}
          onManualSave={() => void drafts.saveNow()}
          onTitleSave={(title) => {
            if (drafts.current) void drafts.renameDraft(drafts.current.id, title);
          }}
        />
      </section>
    </main>
  );
}
