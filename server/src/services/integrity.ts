import mongoose, { type ClientSession } from 'mongoose';

const keyChains = new Map<string, Promise<void>>();

async function acquireKeyLocks(keys: string[]): Promise<() => void> {
  const sorted = Array.from(new Set(keys)).sort();
  const releases: Array<() => void> = [];

  for (const key of sorted) {
    const prev = keyChains.get(key) ?? Promise.resolve();
    let releaseCurrent!: () => void;
    const current = new Promise<void>((resolve) => {
      releaseCurrent = resolve;
    });
    const chained = prev.then(() => current);
    keyChains.set(key, chained);
    await prev;
    releases.push(() => {
      releaseCurrent();
      if (keyChains.get(key) === chained) {
        keyChains.delete(key);
      }
    });
  }

  return () => {
    for (let i = releases.length - 1; i >= 0; i -= 1) {
      releases[i]();
    }
  };
}

let cachedSupportsTransactions: boolean | null = null;
let cachedConnId: number | null = null;

function supportsTransactions(): boolean {
  const conn = mongoose.connection;
  if (conn.readyState !== 1) return false;
  if (cachedConnId === conn.id && cachedSupportsTransactions !== null) {
    return cachedSupportsTransactions;
  }

  const client = conn.getClient() as unknown as {
    topology?: { description?: { type?: string } };
  };
  const type = client?.topology?.description?.type;
  const supported = type === 'ReplicaSetWithPrimary' || type === 'Sharded';
  cachedConnId = conn.id;
  cachedSupportsTransactions = supported;
  return supported;
}

export function resetTransactionSupportCache(): void {
  cachedSupportsTransactions = null;
  cachedConnId = null;
}

export async function runWithResourceTransaction<T>(
  lockKeys: string[],
  work: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  const release = await acquireKeyLocks(lockKeys);
  try {
    if (!supportsTransactions()) {
      return await work(null);
    }

    const session = await mongoose.startSession();
    try {
      let result!: T;
      await session.withTransaction(async () => {
        result = await work(session);
      });
      return result;
    } finally {
      await session.endSession();
    }
  } finally {
    release();
  }
}
