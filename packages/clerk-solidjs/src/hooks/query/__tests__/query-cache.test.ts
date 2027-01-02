import { createEffect, createRoot, flush } from 'solid-js';
import { describe, expect, it } from 'vitest';
import { deferred } from '../../__tests__/test-utils';
import { hashQueryKey, QueryCache, type QueryKey } from '../query-cache';

const makeKey = (name = 'items'): QueryKey => ({
  stableKey: name,
  authenticated: true,
  tracked: { userId: 'user_1' }
});

const observeReads = <T>(cache: QueryCache, hash: string) => {
  let reads = 0;
  let latestFetching: boolean | undefined;
  let latestData: T | undefined;
  const dispose = createRoot((disposeRoot) => {
    createEffect(
      () => {
        const entry = cache.read<T>(hash);
        return {
          fetching: entry?.fetching,
          data: entry?.data
        };
      },
      (snapshot) => {
        reads += 1;
        latestFetching = snapshot.fetching;
        latestData = snapshot.data;
      }
    );
    return disposeRoot;
  });
  flush();
  return {
    reads: () => reads,
    fetching: () => latestFetching,
    data: () => latestData,
    dispose
  };
};

describe('QueryCache.setData', () => {
  it('writes direct values synchronously and supersedes an in-flight fetch', async () => {
    const cache = new QueryCache();
    const key = makeKey();
    const hash = hashQueryKey(key);
    const pendingFetch = deferred<string>();

    const fetchPromise = cache.fetch(key, () => pendingFetch.promise);
    expect(cache.peek(hash)?.fetching).toBe(true);

    const setPromise = cache.setData(key, 'manual');
    expect(cache.peek(hash)?.data).toBe('manual');
    expect(cache.peek(hash)?.fetching).toBe(false);
    await expect(setPromise).resolves.toBe('manual');

    pendingFetch.resolve('stale-fetch');
    await fetchPromise;
    expect(cache.peek(hash)?.data).toBe('manual');
  });

  it('does not mutate or notify when the entry is removed while awaiting an updater', async () => {
    const cache = new QueryCache();
    const key = makeKey();
    const hash = hashQueryKey(key);
    await cache.setData(key, 'initial');

    const observer = observeReads<string>(cache, hash);

    try {
      const updater = deferred<string>();
      const setPromise = cache.setData(key, () => updater.promise);

      cache.remove((k) => k.stableKey === key.stableKey);
      flush();
      const readsAfterRemove = observer.reads();
      expect(cache.peek(hash)).toBeUndefined();

      updater.resolve('stale-update');
      await expect(setPromise).resolves.toBe('stale-update');
      flush();

      expect(cache.peek(hash)).toBeUndefined();
      expect(observer.reads()).toBe(readsAfterRemove);
    } finally {
      observer.dispose();
    }
  });

  it('does not clobber a newer setData call that runs while an earlier updater awaits', async () => {
    const cache = new QueryCache();
    const key = makeKey();
    const hash = hashQueryKey(key);
    await cache.setData(key, 'initial');

    const slowUpdater = deferred<string>();
    const first = cache.setData(key, () => slowUpdater.promise);
    await cache.setData(key, 'newer');

    slowUpdater.resolve('older');
    await expect(first).resolves.toBe('older');

    expect(cache.peek(hash)?.data).toBe('newer');
  });

  it('does not clobber a newer fetch started while an updater awaits', async () => {
    const cache = new QueryCache();
    const key = makeKey();
    const hash = hashQueryKey(key);
    await cache.setData(key, 'initial');

    const slowUpdater = deferred<string>();
    const newerFetch = deferred<string>();

    const first = cache.setData(key, () => slowUpdater.promise);
    const fetchPromise = cache.fetch(key, () => newerFetch.promise, {
      force: true
    });
    expect(cache.peek(hash)?.fetching).toBe(true);

    slowUpdater.resolve('stale-setData');
    await expect(first).resolves.toBe('stale-setData');

    // The newer fetch must still be active and unaffected.
    expect(cache.peek(hash)?.fetching).toBe(true);
    expect(cache.peek(hash)?.data).toBe('initial');

    newerFetch.resolve('fresh-fetch');
    await fetchPromise;
    expect(cache.peek(hash)?.fetching).toBe(false);
    expect(cache.peek(hash)?.data).toBe('fresh-fetch');
  });

  it('does not mutate or notify if a synchronous updater removes the entry', async () => {
    const cache = new QueryCache();
    const key = makeKey();
    const hash = hashQueryKey(key);
    await cache.setData(key, 'initial');
    const removedEntry = cache.peek(hash)!;

    const observer = observeReads<string>(cache, hash);

    try {
      const pending = cache.setData(key, () => {
        cache.remove((k) => k.stableKey === key.stableKey);
        return 'should-not-write';
      });
      flush();
      const readsAfterRemove = observer.reads();

      const result = await pending;
      flush();

      expect(result).toBe('should-not-write');
      expect(cache.peek(hash)).toBeUndefined();
      expect(removedEntry.data).toBe('initial');
      expect(observer.reads()).toBe(readsAfterRemove);
    } finally {
      observer.dispose();
    }
  });

  it('clears fetching state if an updater rejects after superseding an in-flight fetch', async () => {
    const cache = new QueryCache();
    const key = makeKey();
    const hash = hashQueryKey(key);
    const pendingFetch = deferred<string>();

    const fetchPromise = cache.fetch(key, () => pendingFetch.promise);
    expect(cache.peek(hash)?.fetching).toBe(true);

    const failure = new Error('updater failed');
    await expect(
      cache.setData(key, () => Promise.reject(failure))
    ).rejects.toBe(failure);

    expect(cache.peek(hash)?.fetching).toBe(false);
    expect(cache.peek(hash)?.promise).toBeUndefined();

    pendingFetch.resolve('stale-fetch');
    await fetchPromise;
    expect(cache.peek(hash)?.data).toBeUndefined();
  });

  it('notifies reactive readers immediately when an async updater supersedes an in-flight fetch', async () => {
    const cache = new QueryCache();
    const key = makeKey();
    const hash = hashQueryKey(key);
    const pendingFetch = deferred<string>();
    const updater = deferred<string>();
    const observer = observeReads<string>(cache, hash);

    try {
      const fetchPromise = cache.fetch(key, () => pendingFetch.promise);
      flush();
      expect(observer.fetching()).toBe(true);

      const setPromise = cache.setData(key, () => updater.promise);
      flush();
      expect(observer.fetching()).toBe(false);

      updater.resolve('updated');
      await expect(setPromise).resolves.toBe('updated');
      flush();
      expect(observer.fetching()).toBe(false);
      expect(observer.data()).toBe('updated');

      pendingFetch.resolve('stale-fetch');
      await fetchPromise;
      flush();
      expect(observer.data()).toBe('updated');
    } finally {
      observer.dispose();
    }
  });

  it('does not leave reactive fetching stuck true when a rejecting setData supersedes a pending async setData', async () => {
    const cache = new QueryCache();
    const key = makeKey();
    const hash = hashQueryKey(key);
    const pendingFetch = deferred<string>();
    const slowUpdater = deferred<string>();
    const observer = observeReads<string>(cache, hash);

    try {
      const fetchPromise = cache.fetch(key, () => pendingFetch.promise);
      flush();
      expect(observer.fetching()).toBe(true);

      const firstSet = cache.setData(key, () => slowUpdater.promise);
      const failure = new Error('second updater failed');
      const secondSet = cache.setData(key, () => Promise.reject(failure));

      await expect(secondSet).rejects.toBe(failure);
      flush();
      expect(observer.fetching()).toBe(false);

      slowUpdater.resolve('stale-first');
      pendingFetch.resolve('stale-fetch');
      await Promise.all([firstSet, fetchPromise]);
      flush();
      expect(observer.fetching()).toBe(false);
      expect(observer.data()).toBeUndefined();
    } finally {
      observer.dispose();
    }
  });
});
