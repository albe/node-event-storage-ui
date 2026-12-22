import { useState } from 'react';

const PAGE_SIZE = 25;

/**
 * Pages through a list of the given length on the client.
 * The page is kept within bounds when the list shrinks, e.g. because it is filtered.
 */
export default function usePagination(length) {
  const [requestedStart, setStart] = useState(0);
  const lastStart = length > 0 ? Math.floor((length - 1) / PAGE_SIZE) * PAGE_SIZE : 0;
  const start = Math.min(requestedStart, lastStart);
  const end = Math.min(start + PAGE_SIZE, length);

  return {
    start,
    end,
    prevPage: start > 0 ? () => setStart(start - PAGE_SIZE) : null,
    nextPage: end < length ? () => setStart(end) : null
  };
}
