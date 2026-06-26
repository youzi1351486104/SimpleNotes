import { useFloatingInteraction } from '../hooks/useFloatingInteraction';
import { useDrafts } from '../state/draftsStore';
import { useSettings } from '../state/settingsStore';
import { DraftEditor } from './DraftEditor';
import { DraftList } from './DraftList';
import appIcon from '../../../resources/icon.png';

export function FloatingShell() {
  const drafts = useDrafts();
  const { settings } = useSettings();
  const floating = useFloatingInteraction(settings?.collapseDelayMs);

  if (floating.collapsed) {
    if (floating.expanding) return null;

    return (
      <button
        className={floating.dockedIcon ? `floating-icon docked docked-${floating.dockedIcon}` : 'floating-icon'}
        aria-label="打开悬浮框"
        onPointerDown={floating.beginIconDrag}
        onPointerMove={floating.moveIcon}
        onPointerUp={floating.endIconDrag}
        onPointerCancel={floating.endIconDrag}
        onContextMenu={floating.openFloatingContextMenu}
        onClick={floating.expandFromIcon}
      >
        <img className="floating-icon-image" src={appIcon} alt="" aria-hidden="true" />
      </button>
    );
  }

  return (
    <main
      className="floating-panel"
      onMouseEnter={floating.cancelCollapseTimer}
      onMouseLeave={floating.scheduleMouseLeaveCollapse}
      onCompositionStart={() => floating.setCompositionState(true)}
      onCompositionEnd={() => floating.setCompositionState(false)}
    >
      <header
        className="floating-titlebar"
        onPointerDown={floating.beginPanelDrag}
        onPointerMove={floating.movePanel}
        onPointerUp={floating.endPanelDrag}
        onPointerCancel={floating.endPanelDrag}
      >
        <button
          className="icon-button"
          aria-label="切换草稿列表"
          onClick={() => floating.setMode(floating.mode === 'list' ? 'editor' : 'list')}
        >
          ☰
        </button>
        <strong>简记</strong>
        <button
          className="icon-button app-button-primary"
          aria-label="新建草稿"
          onClick={() => {
            floating.setMode('editor');
            void drafts.createDraft();
          }}
        >
          +
        </button>
      </header>

      {floating.mode === 'list' ? (
        <DraftList
          drafts={drafts.drafts}
          currentDraftId={drafts.current?.id ?? null}
          onOpen={(id) => {
            floating.setMode('editor');
            void drafts.openDraft(id);
          }}
          onDelete={(id) => void drafts.deleteDraft(id)}
          onTogglePin={(id, pinned) => void drafts.togglePin(id, pinned)}
        />
      ) : (
        <DraftEditor
          title={drafts.current?.title ?? ''}
          value={drafts.current?.content ?? ''}
          saveState={drafts.saveState}
          disabled={!drafts.current}
          onChange={drafts.updateContent}
          onManualSave={() => void drafts.saveNow()}
          onCompositionStart={() => floating.setCompositionState(true)}
          onCompositionEnd={() => floating.setCompositionState(false)}
          onTitleSave={(title) => {
            if (drafts.current) void drafts.renameDraft(drafts.current.id, title);
          }}
        />
      )}
      <button
        type="button"
        className="floating-collapse-button icon-button"
        aria-label="收起悬浮框"
        title="收起悬浮框"
        onClick={floating.collapseNow}
      >
        ▾
      </button>
    </main>
  );
}
