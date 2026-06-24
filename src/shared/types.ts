export type DraftId = string;

export type DraftTitleSource = 'content' | 'manual';

export type DraftMeta = {
  id: DraftId;
  title: string;
  titleSource?: DraftTitleSource;
  fileName: string;
  filePath?: string;
  preview?: string;
  createdAt: string;
  updatedAt: string;
  pinned: boolean;
  deletedAt: string | null;
};

export type Draft = DraftMeta & {
  content: string;
};

export type FloatingMode = 'editor' | 'list';

export type FloatingIconPosition = {
  x: number;
  y: number;
};

export type FloatingDockedEdge = 'left' | 'right' | 'top' | 'bottom';

export type FloatingExpandedSize = {
  width: number;
  height: number;
};

export type FloatingState = {
  visible: boolean;
  collapsed: boolean;
  mode: FloatingMode;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  iconPosition: {
    x: number;
    y: number;
  };
};

export type Settings = {
  dataDir: string;
  autoStart: boolean;
  summonShortcut: string;
  mainWindowShortcut: string | null;
  collapseDelayMs: number;
  windowOpacity: number;
  iconOpacity: number;
  floatingIconPosition?: FloatingIconPosition | null;
  floatingExpandedSize?: FloatingExpandedSize;
  showFloatingIconOnStart: boolean;
  markdownPreview: 'off' | 'split' | 'preview';
};

export type DraftCreateInput = {
  content?: string;
};

export type DraftUpdateInput = {
  id: DraftId;
  content: string;
};
