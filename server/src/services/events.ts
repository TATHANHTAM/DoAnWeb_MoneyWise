import type { Response } from 'express';

// Single-instance SSE connection registry keyed by userId.
// shortcut: in-memory map fits one Render instance; use Redis pub/sub to scale horizontally.
const clientsByUser = new Map<string, Set<Response>>();

export function addSseClient(userId: string, res: Response, expiresAtMs: number): void {
  let set = clientsByUser.get(userId);
  if (!set) {
    set = new Set();
    clientsByUser.set(userId, set);
  }
  set.add(res);

  res.write(`event: ready\ndata: ${JSON.stringify({ connected: true })}\n\n`);
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const heartbeat = setInterval(() => {
    if (!res.writableEnded) {
      res.write(': ping\n\n');
    }
  }, 25000);

  const ttlMs = Math.max(1000, expiresAtMs - Date.now());
  const expiryTimer = setTimeout(() => {
    if (!res.writableEnded) {
      res.write(`event: expired\ndata: ${JSON.stringify({ reason: 'token_expired' })}\n\n`);
      res.end();
    }
  }, ttlMs);

  const cleanup = () => {
    clearInterval(heartbeat);
    clearTimeout(expiryTimer);
    const current = clientsByUser.get(userId);
    if (current) {
      current.delete(res);
      if (current.size === 0) {
        clientsByUser.delete(userId);
      }
    }
  };

  res.on('close', cleanup);
  res.on('error', cleanup);
}

export function emitUserChanged(userId: string, entity: string): void {
  const set = clientsByUser.get(userId);
  if (!set || set.size === 0) return;

  const payload = JSON.stringify({ entity, at: new Date().toISOString() });
  const frame = `event: changed\ndata: ${payload}\n\n`;

  for (const res of set) {
    if (!res.writableEnded) {
      res.write(frame);
    }
  }
}

export function closeUserConnections(userId: string): void {
  const set = clientsByUser.get(userId);
  if (!set) return;
  for (const res of Array.from(set)) {
    if (!res.writableEnded) {
      res.write(`event: revoked\ndata: ${JSON.stringify({ reason: 'session_revoked' })}\n\n`);
      res.end();
    }
  }
  clientsByUser.delete(userId);
}

export function getActiveClientCount(userId: string): number {
  return clientsByUser.get(userId)?.size ?? 0;
}
