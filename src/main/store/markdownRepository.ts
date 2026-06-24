import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import crypto from 'node:crypto';
import type { Draft, DraftCreateInput, DraftId, DraftMeta, DraftTitleSource, DraftUpdateInput } from '../../shared/types';
import { deriveDraftTitle, previewDraft, sanitizeFilePart, sortDraftsForList } from '../../shared/draftUtils';
import { draftsDir, indexPath, trashDir } from './paths';

type IndexFile = {
  drafts: DraftMeta[];
  currentDraftId: DraftId | null;
};

const EMPTY_INDEX: IndexFile = {
  drafts: [],
  currentDraftId: null
};

function nowIso(): string {
  return new Date().toISOString();
}

function createId(): DraftId {
  return crypto.randomUUID();
}

function recoveredId(kind: 'drafts' | 'trash', fileName: string): DraftId {
  return crypto.createHash('sha1').update(`${kind}:${fileName}`).digest('hex');
}

function normalizeIndex(value: Partial<IndexFile>): IndexFile {
  const drafts = Array.isArray(value.drafts) ? value.drafts : [];
  const currentDraftId = drafts.some((draft) => draft.id === value.currentDraftId) ? (value.currentDraftId ?? null) : null;
  return { drafts, currentDraftId };
}

export class MarkdownRepository {
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly dataDir: string,
    private readonly resolveSaveDir: () => Promise<string> = async () => dataDir
  ) {}

  async init(): Promise<void> {
    await this.initDirsOnly();
    if (!existsSync(indexPath(this.dataDir))) {
      await this.writeIndex({ ...EMPTY_INDEX, drafts: [] });
    }
  }

  async listDrafts(): Promise<DraftMeta[]> {
    const index = await this.readIndex();
    return sortDraftsForList(index.drafts.filter((draft) => draft.deletedAt === null));
  }

  async listTrash(): Promise<DraftMeta[]> {
    const index = await this.readIndex();
    return sortDraftsForList(index.drafts.filter((draft) => draft.deletedAt !== null));
  }

  async getDraft(id: DraftId): Promise<Draft> {
    const index = await this.readIndex();
    const meta = this.requireMeta(index, id);
    const content = await readFile(this.filePathFor(meta), 'utf8');
    return { ...meta, content };
  }

  async getTrashDraft(id: DraftId): Promise<Draft> {
    const index = await this.readIndex();
    const meta = this.requireMeta(index, id);
    if (!meta.deletedAt) throw new Error('Draft is not in trash');
    const content = await readFile(this.filePathFor(meta), 'utf8');
    return { ...meta, content };
  }

  async createDraft(input: DraftCreateInput = {}): Promise<Draft> {
    return this.enqueueWrite(async () => {
      await this.init();
      const saveDir = await this.resolveSaveDir();
      await this.ensureDraftDirs(saveDir);
      const content = input.content ?? '';
      const createdAt = nowIso();
      const title = deriveDraftTitle(content);
      const id = createId();
      const fileName = `${createdAt.slice(0, 16).replace(/[-:T]/g, '')}-${sanitizeFilePart(title)}-${id.slice(0, 8)}.md`;
      const filePath = join(draftsDir(saveDir), fileName);
      const meta: DraftMeta = {
        id,
        title,
        titleSource: 'content',
        fileName,
        filePath,
        createdAt,
        updatedAt: createdAt,
        pinned: false,
        deletedAt: null
      };

      const index = await this.readIndex();
      index.drafts.push(meta);
      index.currentDraftId = meta.id;
      await writeFile(filePath, content, 'utf8');
      await this.writeIndex(index);
      return { ...meta, content };
    });
  }

  async updateDraft(input: DraftUpdateInput): Promise<Draft> {
    return this.enqueueWrite(async () => {
      const index = await this.readIndex();
      const meta = this.requireMeta(index, input.id);
      if (meta.deletedAt) throw new Error('Cannot update a draft in trash');

      meta.updatedAt = nowIso();
      await writeFile(this.filePathFor(meta), input.content, 'utf8');
      await this.writeIndex(index);
      return { ...meta, content: input.content };
    });
  }

  async renameDraft(id: DraftId, title: string, titleSource: DraftTitleSource = 'manual'): Promise<DraftMeta> {
    return this.enqueueWrite(async () => {
      const index = await this.readIndex();
      const meta = this.requireMeta(index, id);
      meta.title = title.trim() || deriveDraftTitle('');
      meta.titleSource = titleSource;
      meta.updatedAt = nowIso();
      await this.writeIndex(index);
      return meta;
    });
  }

  async setPinned(id: DraftId, pinned: boolean): Promise<DraftMeta> {
    return this.enqueueWrite(async () => {
      const index = await this.readIndex();
      const meta = this.requireMeta(index, id);
      meta.pinned = pinned;
      meta.updatedAt = nowIso();
      await this.writeIndex(index);
      return meta;
    });
  }

  async moveToTrash(id: DraftId): Promise<DraftMeta> {
    return this.enqueueWrite(async () => {
      const index = await this.readIndex();
      const meta = this.requireMeta(index, id);
      if (meta.deletedAt) return meta;
      const target = join(trashDir(this.dataRootFor(meta)), meta.fileName);
      const source = this.filePathFor(meta);
      await mkdir(dirname(target), { recursive: true });
      try {
        await rename(source, target);
      } catch (error) {
        if (!isEnoent(error) || !existsSync(target)) throw error;
      }
      meta.deletedAt = nowIso();
      meta.updatedAt = nowIso();
      meta.filePath = target;
      if (index.currentDraftId === id) index.currentDraftId = null;
      await this.writeIndex(index);
      return meta;
    });
  }

  async restoreFromTrash(id: DraftId): Promise<DraftMeta> {
    return this.enqueueWrite(async () => {
      const index = await this.readIndex();
      const meta = this.requireMeta(index, id);
      if (!meta.deletedAt) return meta;
      const target = join(draftsDir(this.dataRootFor(meta)), meta.fileName);
      await mkdir(dirname(target), { recursive: true });
      await rename(this.filePathFor(meta), target);
      meta.deletedAt = null;
      meta.updatedAt = nowIso();
      meta.filePath = target;
      await this.writeIndex(index);
      return meta;
    });
  }

  async deleteForever(id: DraftId): Promise<void> {
    return this.enqueueWrite(async () => {
      const index = await this.readIndex();
      const meta = this.requireMeta(index, id);
      await rm(this.filePathFor(meta), { force: true });
      index.drafts = index.drafts.filter((draft) => draft.id !== id);
      if (index.currentDraftId === id) index.currentDraftId = null;
      await this.writeIndex(index);
    });
  }

  async clearTrash(): Promise<void> {
    return this.enqueueWrite(async () => {
      const index = await this.readIndex();
      const trash = index.drafts.filter((draft) => draft.deletedAt !== null);
      await Promise.all(trash.map((draft) => rm(this.filePathFor(draft), { force: true })));
      index.drafts = index.drafts.filter((draft) => draft.deletedAt === null);
      await this.writeIndex(index);
    });
  }

  private async readIndex(): Promise<IndexFile> {
    await this.initDirsOnly();
    if (!existsSync(indexPath(this.dataDir))) return this.rebuildIndex();

    try {
      const raw = await readFile(indexPath(this.dataDir), 'utf8');
      if (raw.trim().length === 0) return this.rebuildIndex();
      return this.hydrateIndex(normalizeIndex(JSON.parse(raw) as Partial<IndexFile>));
    } catch {
      return this.rebuildIndex();
    }
  }

  private async writeIndex(index: IndexFile): Promise<void> {
    await this.initDirsOnly();
    const target = indexPath(this.dataDir);
    const temp = `${target}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temp, JSON.stringify(index, null, 2), 'utf8');
    await rename(temp, target);
  }

  private async rebuildIndex(): Promise<IndexFile> {
    const [drafts, trash] = await Promise.all([this.readMetasFromDirectory('drafts'), this.readMetasFromDirectory('trash')]);
    const activeDrafts = sortDraftsForList(drafts);
    const index: IndexFile = {
      drafts: [...drafts, ...trash],
      currentDraftId: activeDrafts[0]?.id ?? null
    };
    await this.writeIndex(index);
    return index;
  }

  private async readMetasFromDirectory(kind: 'drafts' | 'trash'): Promise<DraftMeta[]> {
    const baseDir = kind === 'drafts' ? draftsDir(this.dataDir) : trashDir(this.dataDir);
    const entries = await readdir(baseDir, { withFileTypes: true });
    const files = entries.filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.md'));

    return Promise.all(
      files.map(async (entry) => {
        const filePath = join(baseDir, entry.name);
        const [content, fileStat] = await Promise.all([readFile(filePath, 'utf8'), stat(filePath)]);
        const updatedAt = fileStat.mtime.toISOString();
        return {
          id: recoveredId(kind, entry.name),
          title: deriveDraftTitle(content),
          titleSource: 'content' as const,
          fileName: entry.name,
          filePath,
          preview: previewDraft(content),
          createdAt: fileStat.birthtime.toISOString(),
          updatedAt,
          pinned: false,
          deletedAt: kind === 'trash' ? updatedAt : null
        };
      })
    );
  }

  private async initDirsOnly(): Promise<void> {
    await this.ensureDraftDirs(this.dataDir);
  }

  private async ensureDraftDirs(dataDir: string): Promise<void> {
    await mkdir(draftsDir(dataDir), { recursive: true });
    await mkdir(trashDir(dataDir), { recursive: true });
  }

  private requireMeta(index: IndexFile, id: DraftId): DraftMeta {
    const meta = index.drafts.find((draft) => draft.id === id);
    if (!meta) throw new Error(`Draft not found: ${id}`);
    return meta;
  }

  private hydrateIndex(index: IndexFile): IndexFile {
    return {
      ...index,
      drafts: index.drafts.map((draft) => ({
        ...draft,
        filePath: draft.filePath ?? join(draft.deletedAt ? trashDir(this.dataDir) : draftsDir(this.dataDir), draft.fileName)
      }))
    };
  }

  private filePathFor(meta: DraftMeta): string {
    return meta.filePath ?? join(meta.deletedAt ? trashDir(this.dataDir) : draftsDir(this.dataDir), meta.fileName);
  }

  private dataRootFor(meta: DraftMeta): string {
    return dirname(dirname(this.filePathFor(meta)));
  }

  private enqueueWrite<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.writeQueue.then(operation, operation);
    this.writeQueue = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }
}

function isEnoent(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 'ENOENT');
}
