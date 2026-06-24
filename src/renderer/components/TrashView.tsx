import { useEffect, useRef, useState } from 'react';
import type { Draft, DraftId, DraftMeta } from '../../shared/types';
import { jianji } from '../bridge';

export function TrashView() {
  const [trash, setTrash] = useState<DraftMeta[]>([]);
  const [selected, setSelected] = useState<Draft | null>(null);
  const refreshRequest = useRef(0);

  async function refresh(): Promise<DraftMeta[]> {
    const requestId = ++refreshRequest.current;
    const nextTrash = await jianji.trash.list();
    if (requestId === refreshRequest.current) setTrash(nextTrash);
    return nextTrash;
  }

  async function openTrashDraft(id: DraftId): Promise<void> {
    setSelected(await jianji.trash.get(id));
  }

  async function restoreDraft(id: DraftId): Promise<void> {
    await jianji.trash.restore(id);
    if (selected?.id === id) setSelected(null);
    await refresh();
  }

  async function deleteForever(draft: DraftMeta): Promise<void> {
    if (!window.confirm(`确认彻底删除“${draft.title}”吗？`)) return;
    await jianji.trash.deleteForever(draft.id);
    if (selected?.id === draft.id) setSelected(null);
    await refresh();
  }

  async function clearTrash(): Promise<void> {
    if (!window.confirm('确认清空回收站吗？此操作不可恢复。')) return;
    await jianji.trash.clear();
    setSelected(null);
    await refresh();
  }

  useEffect(() => {
    void refresh();
  }, []);

  return (
    <main className="main-window trash-window">
      <aside className="main-sidebar trash-sidebar surface-panel">
        <div className="main-toolbar toolbar-surface">
          <button className="app-button" onClick={() => (window.location.hash = '/main')}>
            主页
          </button>
          <button className="app-button app-button-danger" onClick={() => void clearTrash()}>
            清空回收站
          </button>
        </div>
        <h1 className="trash-heading">回收站</h1>
        <section className="trash-list" aria-label="已删除列表">
          {trash.length === 0 ? (
            <div className="draft-list-empty">回收站为空</div>
          ) : (
            trash.map((draft) => (
              <article className={`trash-item ${selected?.id === draft.id ? 'active' : ''}`} key={draft.id}>
                <button className="trash-title-button" title={draft.title} onClick={() => void openTrashDraft(draft.id)}>
                  {draft.title}
                </button>
                <span className="trash-date">{draft.updatedAt}</span>
                <div className="trash-actions">
                  <button className="app-button app-button-ghost" onClick={() => void restoreDraft(draft.id)}>
                    恢复
                  </button>
                  <button className="app-button app-button-danger danger-button" onClick={() => void deleteForever(draft)}>
                    彻底删除
                  </button>
                </div>
              </article>
            ))
          )}
        </section>
      </aside>

      <section className="main-editor trash-preview editor-surface">
        {selected ? (
          <>
            <div className="editor-status">
              <strong>{selected.title}</strong>
              <span>{selected.deletedAt ? `删除于 ${selected.deletedAt}` : ''}</span>
            </div>
            <textarea aria-label="已删除文稿内容" value={selected.content} readOnly />
          </>
        ) : (
          <div className="trash-empty-preview">{trash.length === 0 ? '回收站为空' : '未选择文稿'}</div>
        )}
      </section>
    </main>
  );
}
