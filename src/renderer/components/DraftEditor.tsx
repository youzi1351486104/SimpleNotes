import { useEffect, useState } from 'react';

type Props = {
  title: string;
  value: string;
  saveState: 'idle' | 'saving' | 'saved' | 'error';
  onChange: (value: string) => void;
  onManualSave: () => void;
  onTitleSave: (title: string) => void;
  disabled?: boolean;
  onCompositionStart?: () => void;
  onCompositionEnd?: () => void;
};

export function DraftEditor({
  title,
  value,
  saveState,
  onChange,
  onManualSave,
  onTitleSave,
  disabled = false,
  onCompositionStart,
  onCompositionEnd
}: Props) {
  const [draftTitle, setDraftTitle] = useState(title);

  useEffect(() => {
    setDraftTitle(title);
  }, [title]);

  const saveTitle = () => {
    if (disabled) return;
    const nextTitle = draftTitle.trim();
    if (nextTitle !== title) onTitleSave(nextTitle);
  };

  return (
    <section className="draft-editor">
      <div className="editor-status">
        <input
          className="editor-title-input"
          aria-label="草稿标题"
          value={draftTitle}
          disabled={disabled}
          onChange={(event) => setDraftTitle(event.target.value)}
          onBlur={saveTitle}
          onCompositionStart={onCompositionStart}
          onCompositionEnd={onCompositionEnd}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              saveTitle();
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              setDraftTitle(title);
            }
          }}
        />
        <span>{saveState === 'saved' ? '已保存' : saveState === 'saving' ? '保存中' : saveState === 'error' ? '保存失败' : ''}</span>
      </div>
      <textarea
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onCompositionStart={onCompositionStart}
        onCompositionEnd={onCompositionEnd}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
            event.preventDefault();
            onManualSave();
          }
        }}
        aria-label="Markdown 草稿编辑器"
      />
    </section>
  );
}
