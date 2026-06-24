import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Draft, DraftId, DraftMeta } from '../../shared/types';
import { deriveDraftTitle, previewDraft, sortDraftsForList } from '../../shared/draftUtils';
import { jianji } from '../bridge';

export function useDrafts() {
  const [drafts, setDrafts] = useState<DraftMeta[]>([]);
  const [current, setCurrent] = useState<Draft | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const saveTimer = useRef<number | null>(null);
  const hasLocalChanges = useRef(false);
  const localMutationInFlight = useRef(false);

  const clearSaveTimer = useCallback(() => {
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
  }, []);

  const refreshList = useCallback(async () => {
    const list = sortDraftsForList(await jianji.drafts.list());
    setDrafts(list);
    return list;
  }, []);

  const fillAutomaticTitle = useCallback(
    async (draft: Draft | null) => {
      if (!draft || draft.titleSource === 'manual') return;
      const derivedTitle = deriveDraftTitle(draft.content);
      if (derivedTitle === draft.title) return;

      const renamed = await jianji.drafts.rename(draft.id, derivedTitle, 'content');
      setCurrent((activeDraft) => (activeDraft?.id === draft.id ? { ...activeDraft, ...renamed } : activeDraft));
      await refreshList();
    },
    [refreshList]
  );

  const syncFromRepository = useCallback(async () => {
    if (localMutationInFlight.current) return;

    const list = sortDraftsForList(await jianji.drafts.list());
    setDrafts(list);

    if (!current || hasLocalChanges.current) return;

    if (list.some((draft) => draft.id === current.id)) {
      const fresh = await jianji.drafts.get(current.id);
      setCurrent(fresh);
      return;
    }

    if (list[0]) {
      const fresh = await jianji.drafts.get(list[0].id);
      setCurrent(fresh);
      return;
    }

    setCurrent(null);
  }, [current]);

  const openDraft = useCallback(
    async (id: DraftId) => {
      if (current?.id !== id) await fillAutomaticTitle(current);
      const draft = await jianji.drafts.get(id);
      hasLocalChanges.current = false;
      setCurrent(draft);
    },
    [current, fillAutomaticTitle]
  );

  const createDraft = useCallback(
    async (content = '') => {
      localMutationInFlight.current = true;
      try {
        await fillAutomaticTitle(current);
        const draft = await jianji.drafts.create({ content });
        hasLocalChanges.current = false;
        setCurrent(draft);
        await refreshList();
      } finally {
        localMutationInFlight.current = false;
      }
    },
    [current, fillAutomaticTitle, refreshList]
  );

  const saveNow = useCallback(
    async (content = current?.content) => {
      if (!current || content === undefined) return;
      setSaveState('saving');
      try {
        const saved = await jianji.drafts.update({ id: current.id, content });
        hasLocalChanges.current = false;
        setCurrent(saved);
        await refreshList();
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    },
    [current, refreshList]
  );

  const updateContent = useCallback(
    (content: string) => {
      if (!current) return;
      const updated = {
        ...current,
        content,
        preview: previewDraft(content),
        updatedAt: new Date().toISOString()
      };
      hasLocalChanges.current = true;
      setCurrent(updated);
      setSaveState('idle');
      clearSaveTimer();
      saveTimer.current = window.setTimeout(() => void saveNow(content), 500);
    },
    [clearSaveTimer, current, saveNow]
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const list = sortDraftsForList(await jianji.drafts.list());
        if (cancelled) return;
        setDrafts(list);

        if (list[0]) {
          const draft = await jianji.drafts.get(list[0].id);
          if (!cancelled) {
            hasLocalChanges.current = false;
            setCurrent(draft);
          }
          return;
        }

        const draft = await jianji.drafts.create({ content: '' });
        if (cancelled) return;
        hasLocalChanges.current = false;
        setCurrent(draft);
        await refreshList();
      } catch {
        if (!cancelled) setSaveState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshList]);

  useEffect(() => {
    return jianji.events?.onFilesChanged?.(() => {
      void syncFromRepository();
    });
  }, [syncFromRepository]);

  useEffect(() => {
    return jianji.events?.onDraftsChanged?.(() => {
      void syncFromRepository();
    });
  }, [syncFromRepository]);

  useEffect(() => {
    return () => {
      clearSaveTimer();
    };
  }, [clearSaveTimer]);

  const currentPreview = useMemo(() => (current ? previewDraft(current.content) : ''), [current]);

  return {
    drafts,
    current,
    currentPreview,
    saveState,
    refreshList,
    openDraft,
    createDraft,
    updateContent,
    saveNow,
    renameDraft: async (id: DraftId, title: string) => {
      const renamed = await jianji.drafts.rename(id, title);
      setCurrent((draft) => (draft?.id === id ? { ...draft, ...renamed } : draft));
      await refreshList();
    },
    deleteDraft: async (id: DraftId) => {
      localMutationInFlight.current = true;
      try {
        const deletingCurrent = current?.id === id;
        if (deletingCurrent) {
          clearSaveTimer();
          hasLocalChanges.current = false;
          await fillAutomaticTitle(current);
        }

        await jianji.drafts.moveToTrash(id);
        const list = await refreshList();
        if (deletingCurrent) {
          setCurrent(list[0] ? await jianji.drafts.get(list[0].id) : null);
        }
      } finally {
        localMutationInFlight.current = false;
      }
    },
    togglePin: async (id: DraftId, pinned: boolean) => {
      await jianji.drafts.setPinned(id, pinned);
      await refreshList();
    }
  };
}
