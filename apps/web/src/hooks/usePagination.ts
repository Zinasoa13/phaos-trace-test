import { useEffect, useMemo, useState } from "react";

export const TAILLE_PAGE_DEFAUT = 5;

/**
 * Découpe une liste en tranches (5 lignes par défaut).
 * `resetKey` : quand sa valeur change (ex. filtres), on revient à la page 1.
 */
export function usePagination<T>(
  items: T[],
  { pageSize = TAILLE_PAGE_DEFAUT, resetKey }: { pageSize?: number; resetKey?: string } = {},
) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [resetKey]);

  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pageCount); // si la liste rétrécit
  const debut = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const fin = Math.min(current * pageSize, total);

  const pageItems = useMemo(
    () => items.slice((current - 1) * pageSize, current * pageSize),
    [items, current, pageSize],
  );

  return { page: current, setPage, pageCount, pageItems, total, debut, fin };
}

export type PaginationState = ReturnType<typeof usePagination>;
