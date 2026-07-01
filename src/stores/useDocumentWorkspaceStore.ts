import { create } from "zustand";

import type { DocumentKind } from "@/lib/document/detect-kind";
import {
  buffersToWorkspaceFiles,
  clearWorkspaceSession,
  loadWorkspaceSession,
  saveWorkspaceSession,
  type PersistedWorkspaceSession,
} from "@/lib/document/workspace-session";
import type { Sheet } from "@fortune-sheet/core";

type SnapshotHandler = ((options?: SnapshotOptions) => Promise<boolean>) | null;

type DocumentWorkspaceState = {
  sourceFile: File | null;
  outputFile: File | null;
  outputEditorKey: number;
  documentKind: DocumentKind;
  fileName: string | null;
  sourceSheets: Sheet[];
  isHydrating: boolean;
  snapshotHandler: SnapshotHandler;
};

type DocumentWorkspaceActions = {
  loadDocument: (params: {
    sourceFile: File;
    outputFile: File;
    documentKind: Exclude<DocumentKind, null>;
    fileName: string;
  }) => Promise<void>;
  setOutputFile: (file: File) => void;
  bumpOutputEditorKey: () => void;
  setSourceSheets: (sheets: Sheet[]) => void;
  replaceDocumentPair: (sourceFile: File, outputFile: File) => Promise<void>;
  clearDocument: () => Promise<void>;
  applyPersistedSession: (session: PersistedWorkspaceSession) => void;
  persistSession: (session: PersistedWorkspaceSession, options?: { syncMemory?: boolean }) => Promise<void>;
  hydrateFromDisk: () => Promise<boolean>;
  registerSnapshotHandler: (handler: SnapshotHandler) => void;
  requestSnapshot: (options?: SnapshotOptions) => Promise<boolean>;
};

export type DocumentWorkspaceStore = DocumentWorkspaceState & DocumentWorkspaceActions;

export type SnapshotOptions = {
  syncMemory?: boolean;
  /** 不显示「正在自动保存」提示（后台写入 IDB） */
  quiet?: boolean;
};

const EMPTY_STATE: Omit<DocumentWorkspaceState, "isHydrating" | "snapshotHandler"> = {
  sourceFile: null,
  outputFile: null,
  outputEditorKey: 0,
  documentKind: null,
  fileName: null,
  sourceSheets: [],
};

export const useDocumentWorkspaceStore = create<DocumentWorkspaceStore>((set, get) => ({
  ...EMPTY_STATE,
  isHydrating: false,
  snapshotHandler: null,

  loadDocument: async ({ sourceFile, outputFile, documentKind, fileName }) => {
    set({
      sourceFile,
      outputFile,
      documentKind,
      fileName,
      outputEditorKey: 0,
      sourceSheets: [],
    });

    await get().persistSession(
      {
        version: 1,
        documentKind,
        fileName,
        outputEditorKey: 0,
        sourceBuffer: await sourceFile.arrayBuffer(),
        outputBuffer: await outputFile.arrayBuffer(),
        savedAt: Date.now(),
      },
      { syncMemory: false },
    );
  },

  setOutputFile: (outputFile) => set({ outputFile }),

  bumpOutputEditorKey: () => set({ outputEditorKey: get().outputEditorKey + 1 }),

  setSourceSheets: (sourceSheets) => set({ sourceSheets }),

  replaceDocumentPair: async (sourceFile, outputFile) => {
    set((state) => ({
      sourceFile,
      outputFile,
      outputEditorKey: state.outputEditorKey + 1,
      sourceSheets: [],
    }));

    const { documentKind, fileName, outputEditorKey } = get();
    if (!documentKind || !fileName) return;

    await get().persistSession(
      {
        version: 1,
        documentKind,
        fileName,
        outputEditorKey,
        sourceBuffer: await sourceFile.arrayBuffer(),
        outputBuffer: await outputFile.arrayBuffer(),
        savedAt: Date.now(),
      },
      { syncMemory: false },
    );
  },

  clearDocument: async () => {
    set({ ...EMPTY_STATE });
    await clearWorkspaceSession();
  },

  applyPersistedSession: (session) => {
    const { sourceFile, outputFile } = buffersToWorkspaceFiles(session);
    set({
      sourceFile,
      outputFile,
      documentKind: session.documentKind,
      fileName: session.fileName,
      outputEditorKey: session.outputEditorKey,
      sourceSheets: [],
    });
  },

  persistSession: async (session, options) => {
    if (options?.syncMemory !== false) {
      get().applyPersistedSession(session);
    }
    await saveWorkspaceSession(session);
  },

  hydrateFromDisk: async () => {
    if (get().sourceFile) {
      return false;
    }

    set({ isHydrating: true });
    try {
      const session = await loadWorkspaceSession();
      if (!session) return false;

      get().applyPersistedSession(session);
      return true;
    } finally {
      set({ isHydrating: false });
    }
  },

  registerSnapshotHandler: (handler) => set({ snapshotHandler: handler }),

  requestSnapshot: async (options?: SnapshotOptions) => {
    const handler = get().snapshotHandler;
    if (!handler) return false;
    return handler(options);
  },
}));

export function selectHasDocument(state: DocumentWorkspaceState): boolean {
  return Boolean(state.sourceFile && state.documentKind);
}
