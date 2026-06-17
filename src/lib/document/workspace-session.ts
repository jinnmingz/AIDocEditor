export const WORKSPACE_SESSION_VERSION = 1 as const;

type StoredWorkspaceSession = {
  version: typeof WORKSPACE_SESSION_VERSION;
  documentKind: "docx" | "xlsx";
  fileName: string;
  outputEditorKey: number;
  sourceBuffer: Uint8Array;
  outputBuffer: Uint8Array;
  savedAt: number;
};

export type PersistedWorkspaceSession = {
  version: typeof WORKSPACE_SESSION_VERSION;
  documentKind: "docx" | "xlsx";
  fileName: string;
  outputEditorKey: number;
  sourceBuffer: ArrayBuffer;
  outputBuffer: ArrayBuffer;
  savedAt: number;
};

function toStoredSession(session: PersistedWorkspaceSession): StoredWorkspaceSession {
  return {
    ...session,
    sourceBuffer: new Uint8Array(session.sourceBuffer),
    outputBuffer: new Uint8Array(session.outputBuffer),
  };
}

function fromStoredSession(stored: StoredWorkspaceSession): PersistedWorkspaceSession {
  return {
    ...stored,
    sourceBuffer: stored.sourceBuffer.slice().buffer,
    outputBuffer: stored.outputBuffer.slice().buffer,
  };
}

const DB_NAME = "audiodoc-workspace";
const STORE_NAME = "session";
const SESSION_KEY = "current";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available"));
      return;
    }

    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
  });
}

function runTransaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, mode);
        const store = transaction.objectStore(STORE_NAME);
        const request = run(store);

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
        transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed"));
        transaction.oncomplete = () => db.close();
      }),
  );
}

export async function saveWorkspaceSession(session: PersistedWorkspaceSession): Promise<void> {
  await runTransaction("readwrite", (store) => store.put(toStoredSession(session), SESSION_KEY));
}

export async function loadWorkspaceSession(): Promise<PersistedWorkspaceSession | null> {
  try {
    const result = await runTransaction<StoredWorkspaceSession | undefined>("readonly", (store) =>
      store.get(SESSION_KEY),
    );
    if (!result || result.version !== WORKSPACE_SESSION_VERSION) return null;
    if (!(result.sourceBuffer instanceof Uint8Array) || !(result.outputBuffer instanceof Uint8Array)) {
      return null;
    }
    return fromStoredSession(result);
  } catch {
    return null;
  }
}

export async function clearWorkspaceSession(): Promise<void> {
  try {
    await runTransaction("readwrite", (store) => store.delete(SESSION_KEY));
  } catch {
    // Ignore cleanup failures.
  }
}

export function buffersToWorkspaceFiles(session: PersistedWorkspaceSession): {
  sourceFile: File;
  outputFile: File;
} {
  const mimeType =
    session.documentKind === "docx"
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  const normalizedName =
    session.documentKind === "docx"
      ? session.fileName.toLowerCase().endsWith(".docx")
        ? session.fileName
        : `${session.fileName}.docx`
      : session.fileName.toLowerCase().endsWith(".xlsx")
        ? session.fileName
        : `${session.fileName}.xlsx`;

  return {
    sourceFile: new File([session.sourceBuffer], normalizedName, { type: mimeType }),
    outputFile: new File([session.outputBuffer], normalizedName, { type: mimeType }),
  };
}

export async function fileToArrayBuffer(file: File): Promise<ArrayBuffer> {
  return file.arrayBuffer();
}
