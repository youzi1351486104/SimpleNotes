import { useEffect, useRef, useState } from 'react';
import type { DraftId, DraftMeta } from '../../shared/types';
import pinFilledIcon from '../../../resources/pin-filled.svg';
import pinOutlineIcon from '../../../resources/pin-outline.svg';

type Props = {
  drafts: DraftMeta[];
  currentDraftId: DraftId | null;
  onOpen: (id: DraftId) => void;
  onDelete: (id: DraftId) => void;
  onTogglePin: (id: DraftId, pinned: boolean) => void;
};

function shortTime(value: string): string {
  return new Date(value).toLocaleString();
}

function PinIcon({ pinned }: { pinned: boolean }) {
  return (
    <img
      className="pin-icon"
      data-pin-state={pinned ? 'filled' : 'outline'}
      data-pin-image={pinned ? 'pin-filled.svg' : 'pin-outline.svg'}
      aria-hidden="true"
      src={pinned ? pinFilledIcon : pinOutlineIcon}
      alt=""
      draggable={false}
    />
  );
}

export function DraftList({ drafts, currentDraftId, onOpen, onDelete, onTogglePin }: Props) {
  const [deleteHintId, setDeleteHintId] = useState<DraftId | null>(null);
  const hintTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hintTimer.current) window.clearTimeout(hintTimer.current);
    };
  }, []);

  const showDeleteHint = (id: DraftId) => {
    setDeleteHintId(id);
    if (hintTimer.current) window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setDeleteHintId(null), 1500);
  };

  return (
    <section className="draft-list" aria-label="草稿列表">
      {drafts.length === 0 ? <p className="draft-list-empty">列表为空</p> : null}
      {drafts.map((draft) => (
        <article
          key={draft.id}
          className={draft.id === currentDraftId ? 'draft-item active' : 'draft-item'}
          onClick={() => onOpen(draft.id)}
        >
          <div className="draft-row fixed-actions">
            <button
              className="text-title"
              title={draft.title}
              onClick={(event) => {
                event.stopPropagation();
                onOpen(draft.id);
              }}
            >
              {draft.title}
            </button>
            <button
              className={draft.pinned ? 'pin-button pinned' : 'pin-button'}
              aria-label={draft.pinned ? '取消置顶' : '置顶'}
              aria-pressed={draft.pinned}
              onClick={(event) => {
                event.stopPropagation();
                onTogglePin(draft.id, !draft.pinned);
              }}
            >
              <PinIcon pinned={draft.pinned} />
            </button>
            <button
              className="delete-button danger"
              aria-label="删除"
              onClick={(event) => {
                event.stopPropagation();
                showDeleteHint(draft.id);
              }}
              onDoubleClick={(event) => {
                event.stopPropagation();
                setDeleteHintId(null);
                onDelete(draft.id);
              }}
            >
              ×
            </button>
          </div>
          {deleteHintId === draft.id ? <div className="delete-hint">双击删除</div> : null}
          <p className="draft-preview">{draft.preview || shortTime(draft.updatedAt)}</p>
        </article>
      ))}
    </section>
  );
}
