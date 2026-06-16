import type { DocumentType } from "./types";

const SESSION_TTL_MS = 60 * 60 * 1000;

export interface DocumentSession {
  id: string;
  type: DocumentType;
  fileName: string;
  buffer: Buffer;
  createdAt: number;
}

const sessions = new Map<string, DocumentSession>();

function purgeExpiredSessions(now = Date.now()) {
  for (const [id, session] of sessions) {
    if (now - session.createdAt > SESSION_TTL_MS) {
      sessions.delete(id);
    }
  }
}

export function createDocumentSession(
  type: DocumentType,
  buffer: Buffer,
  fileName: string,
): DocumentSession {
  purgeExpiredSessions();

  const session: DocumentSession = {
    id: crypto.randomUUID(),
    type,
    fileName,
    buffer: Buffer.from(buffer),
    createdAt: Date.now(),
  };

  sessions.set(session.id, session);
  return session;
}

export function getDocumentSession(sessionId: string): DocumentSession | null {
  purgeExpiredSessions();

  const session = sessions.get(sessionId);
  if (!session) return null;

  return {
    ...session,
    buffer: Buffer.from(session.buffer),
  };
}

export function deleteDocumentSession(sessionId: string): boolean {
  return sessions.delete(sessionId);
}
