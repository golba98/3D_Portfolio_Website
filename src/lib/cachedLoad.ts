/**
 * Shares one request between callers. Once it resolves, the promise is marked
 * the way React's use() reads synchronously; a failed request can be tried again.
 */
export function cachedLoad<T>(load: () => Promise<T>): () => Promise<T> {
  let request: Promise<T> | null = null;
  return () => {
    if (!request) {
      const pending = load();
      pending.then(
        (value) => Object.assign(pending, { status: 'fulfilled', value }),
        () => {
          request = null;
        },
      );
      request = pending;
    }
    return request;
  };
}
