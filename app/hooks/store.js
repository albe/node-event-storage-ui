import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/**
 * Returns a function that builds a link which keeps the currently selected store (`?store=<name>`).
 */
export default function useStoreLink() {
  const [searchParams] = useSearchParams();
  const store = searchParams.get('store');

  return useCallback(
    (path, params = {}) => {
      const search = new URLSearchParams(store ? { store, ...params } : params).toString();
      return search ? `${path}?${search}` : path;
    },
    [store]
  );
}
