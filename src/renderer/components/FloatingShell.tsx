import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, PointerEvent } from 'react';
import type { FloatingDockedEdge } from '../../shared/types';
import { shouldCancelAutoCollapse } from '../../shared/windowState';
import { jianji } from '../bridge';
import { useDrafts } from '../state/draftsStore';
import { useSettings } from '../state/settingsStore';
import { DraftEditor } from './DraftEditor';
import { DraftList } from './DraftList';
import appIcon from '../../../resources/icon.png';

const WINDOW_DRAG_THRESHOLD_PX = 4;
const DEFAULT_MOUSE_LEAVE_COLLAPSE_DELAY_MS = 1000;
const RESIZE_COLLAPSE_GUARD_MS = 300;
const IME_CANDIDATE_COLLAPSE_GUARD_MS = 1200;

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  dragging: boolean;
};

function inferInitialDockedIcon(): FloatingDockedEdge | null {
  if (window.innerWidth <= 40 && window.innerHeight >= 56) return 'right';
  if (window.innerHeight <= 40 && window.innerWidth >= 56) return 'bottom';
  return null;
}

export function FloatingShell() {
  const drafts = useDrafts();
  const { settings } = useSettings();
  const [collapsed, setCollapsed] = useState(true);
  const [expanding, setExpanding] = useState(false);
  const [mode, setMode] = useState<'editor' | 'list'>('editor');
  const [dockedIcon, setDockedIcon] = useState<FloatingDockedEdge | null>(() => inferInitialDockedIcon());
  const [, setComposingText] = useState(false);
  const collapseTimer = useRef<number | null>(null);
  const resizeGuardTimer = useRef<number | null>(null);
  const compositionGuardTimer = useRef<number | null>(null);
  const collapseDelayMs = useRef(DEFAULT_MOUSE_LEAVE_COLLAPSE_DELAY_MS);
  const composingTextRef = useRef(false);
  const resizingRef = useRef(false);
  const iconDrag = useRef<DragState | null>(null);
  const panelDrag = useRef<DragState | null>(null);
  const suppressNextIconClick = useRef(false);

  const cancelCollapseTimer = () => {
    if (collapseTimer.current) {
      window.clearTimeout(collapseTimer.current);
      collapseTimer.current = null;
    }
  };

  const scheduleMouseLeaveCollapse = () => {
    cancelCollapseTimer();
    if (
      shouldCancelAutoCollapse({
        composingText: composingTextRef.current,
        resizing: resizingRef.current,
        dragging: Boolean(panelDrag.current)
      })
    ) {
      return;
    }

    collapseTimer.current = window.setTimeout(() => {
      if (
        !shouldCancelAutoCollapse({
          composingText: composingTextRef.current,
          resizing: resizingRef.current,
          dragging: Boolean(panelDrag.current)
        })
      ) {
        setCollapsed(true);
        setExpanding(false);
        void jianji.windows.collapseFloating();
      }
    }, collapseDelayMs.current);
  };

  const setCompositionState = (nextComposingText: boolean) => {
    if (compositionGuardTimer.current) {
      window.clearTimeout(compositionGuardTimer.current);
      compositionGuardTimer.current = null;
    }

    if (nextComposingText) {
      cancelCollapseTimer();
      composingTextRef.current = true;
      setComposingText(true);
      return;
    }

    compositionGuardTimer.current = window.setTimeout(() => {
      composingTextRef.current = false;
      setComposingText(false);
      compositionGuardTimer.current = null;
    }, IME_CANDIDATE_COLLAPSE_GUARD_MS);
  };

  const collapseNow = () => {
    cancelCollapseTimer();
    setCollapsed(true);
    setExpanding(false);
    void jianji.windows.collapseFloating();
  };

  const openFloatingContextMenu = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    void jianji.windows.openFloatingContextMenu();
  };

  useEffect(() => {
    return () => {
      cancelCollapseTimer();
      if (compositionGuardTimer.current) window.clearTimeout(compositionGuardTimer.current);
    };
  }, []);

  useEffect(() => {
    const handleResize = () => {
      resizingRef.current = true;
      cancelCollapseTimer();
      if (resizeGuardTimer.current) window.clearTimeout(resizeGuardTimer.current);
      resizeGuardTimer.current = window.setTimeout(() => {
        resizingRef.current = false;
        resizeGuardTimer.current = null;
      }, RESIZE_COLLAPSE_GUARD_MS);
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (resizeGuardTimer.current) window.clearTimeout(resizeGuardTimer.current);
    };
  }, []);

  useEffect(() => {
    collapseDelayMs.current = settings?.collapseDelayMs ?? DEFAULT_MOUSE_LEAVE_COLLAPSE_DELAY_MS;
  }, [settings?.collapseDelayMs]);

  useEffect(() => {
    return jianji.events?.onFloatingCollapsed?.((nextCollapsed) => {
      setCollapsed(nextCollapsed);
      setExpanding(false);
    });
  }, []);

  useEffect(() => {
    return jianji.events?.onFloatingMode?.((nextMode) => setMode(nextMode));
  }, []);

  useEffect(() => {
    return jianji.events?.onFloatingDockedIcon?.((docked) => setDockedIcon(docked));
  }, []);

  const beginIconDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    iconDrag.current = {
      pointerId: event.pointerId,
      startX: event.screenX,
      startY: event.screenY,
      lastX: event.screenX,
      lastY: event.screenY,
      dragging: false
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const moveIcon = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = iconDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const totalX = event.screenX - drag.startX;
    const totalY = event.screenY - drag.startY;
    if (!drag.dragging && Math.hypot(totalX, totalY) < WINDOW_DRAG_THRESHOLD_PX) return;

    drag.dragging = true;
    suppressNextIconClick.current = true;
    if (dockedIcon) setDockedIcon(null);

    const deltaX = event.screenX - drag.lastX;
    const deltaY = event.screenY - drag.lastY;
    drag.lastX = event.screenX;
    drag.lastY = event.screenY;
    if (deltaX !== 0 || deltaY !== 0) void jianji.windows.moveFloating(deltaX, deltaY);
  };

  const endIconDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = iconDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.dragging) {
      suppressNextIconClick.current = true;
      void jianji.windows.finishFloatingMove();
    }
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    iconDrag.current = null;
  };

  const beginPanelDrag = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    if (event.target instanceof HTMLElement && event.target.closest('button,input,textarea')) return;

    cancelCollapseTimer();
    panelDrag.current = {
      pointerId: event.pointerId,
      startX: event.screenX,
      startY: event.screenY,
      lastX: event.screenX,
      lastY: event.screenY,
      dragging: false
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const movePanel = (event: PointerEvent<HTMLElement>) => {
    const drag = panelDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const totalX = event.screenX - drag.startX;
    const totalY = event.screenY - drag.startY;
    if (!drag.dragging && Math.hypot(totalX, totalY) < WINDOW_DRAG_THRESHOLD_PX) return;

    drag.dragging = true;

    const deltaX = event.screenX - drag.lastX;
    const deltaY = event.screenY - drag.lastY;
    drag.lastX = event.screenX;
    drag.lastY = event.screenY;
    if (deltaX !== 0 || deltaY !== 0) void jianji.windows.moveFloating(deltaX, deltaY);
  };

  const endPanelDrag = (event: PointerEvent<HTMLElement>) => {
    const drag = panelDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    panelDrag.current = null;
  };

  if (collapsed) {
    if (expanding) return null;

    return (
      <button
        className={dockedIcon ? `floating-icon docked docked-${dockedIcon}` : 'floating-icon'}
        aria-label="打开悬浮框"
        onPointerDown={beginIconDrag}
        onPointerMove={moveIcon}
        onPointerUp={endIconDrag}
        onPointerCancel={endIconDrag}
        onContextMenu={openFloatingContextMenu}
        onClick={() => {
          if (suppressNextIconClick.current) {
            suppressNextIconClick.current = false;
            return;
          }
          setExpanding(true);
          void jianji.windows.expandFloating();
        }}
      >
        <img className="floating-icon-image" src={appIcon} alt="" aria-hidden="true" />
      </button>
    );
  }

  return (
    <main
      className="floating-panel"
      onMouseEnter={cancelCollapseTimer}
      onMouseLeave={scheduleMouseLeaveCollapse}
      onCompositionStart={() => setCompositionState(true)}
      onCompositionEnd={() => setCompositionState(false)}
    >
      <header
        className="floating-titlebar"
        onPointerDown={beginPanelDrag}
        onPointerMove={movePanel}
        onPointerUp={endPanelDrag}
        onPointerCancel={endPanelDrag}
      >
        <button className="icon-button" aria-label="切换草稿列表" onClick={() => setMode(mode === 'list' ? 'editor' : 'list')}>
          ☰
        </button>
        <strong>简记</strong>
        <button
          className="icon-button app-button-primary"
          aria-label="新建草稿"
          onClick={() => {
            setMode('editor');
            void drafts.createDraft();
          }}
        >
          +
        </button>
      </header>

      {mode === 'list' ? (
        <DraftList
          drafts={drafts.drafts}
          currentDraftId={drafts.current?.id ?? null}
          onOpen={(id) => {
            setMode('editor');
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
          onCompositionStart={() => setCompositionState(true)}
          onCompositionEnd={() => setCompositionState(false)}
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
        onClick={collapseNow}
      >
        ▾
      </button>
    </main>
  );
}
