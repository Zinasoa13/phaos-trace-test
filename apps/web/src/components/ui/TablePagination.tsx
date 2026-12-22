import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

interface TablePaginationProps {
  page: number;
  pageCount: number;
  total: number;
  debut: number;
  fin: number;
  onPageChange: (page: number) => void;
  /** Nom des éléments, pour l'étiquette accessible (ex. « ménages »). */
  libelle?: string;
}

/**
 * Navigation par tranches sous un tableau : première / précédente / suivante / dernière.
 *
 * Position stable : la barre retient la position la plus basse qu'elle a
 * occupée (dernière page incomplète, lignes plus courtes…) et compense l'écart
 * par une marge, pour que le bas du tableau ne « saute » pas d'une page à
 * l'autre. Le repère est remis à zéro quand le nombre de pages change
 * (filtres) ou quand la fenêtre est redimensionnée.
 */
export default function TablePagination({
  page,
  pageCount,
  total,
  debut,
  fin,
  onPageChange,
  libelle = "lignes",
}: TablePaginationProps) {
  const navRef = useRef<HTMLElement>(null);
  const positionMax = useRef(0);
  const compensation = useRef(0);
  const repere = useRef("");

  const stabiliser = useCallback((reinitialiser = false) => {
    const nav = navRef.current;
    const parent = nav?.parentElement;
    if (!nav || !parent) return;
    if (reinitialiser) positionMax.current = 0;
    const naturelle =
      nav.getBoundingClientRect().top - parent.getBoundingClientRect().top - compensation.current;
    positionMax.current = Math.max(positionMax.current, naturelle);
    compensation.current = positionMax.current - naturelle;
    nav.style.setProperty("--pagination-compensation", `${compensation.current}px`);
  }, []);

  // Après chaque rendu (changement de page, liste mise à jour…).
  useLayoutEffect(() => {
    const cle = String(pageCount);
    const reinitialiser = cle !== repere.current;
    repere.current = cle;
    stabiliser(reinitialiser);
  });

  useEffect(() => {
    const surRedimensionnement = () => {
      compensation.current = 0;
      navRef.current?.style.setProperty("--pagination-compensation", "0px");
      stabiliser(true);
    };
    window.addEventListener("resize", surRedimensionnement);
    return () => window.removeEventListener("resize", surRedimensionnement);
  }, [stabiliser]);

  if (total === 0 || pageCount <= 1) return null;

  return (
    <nav ref={navRef} className="pagination" aria-label={`Pagination des ${libelle}`}>
      <span className="pagination__range" aria-live="polite">
        <strong>{debut}–{fin}</strong> sur {total}
      </span>
      <div className="pagination__controls">
        <button type="button" className="pagination__btn" onClick={() => onPageChange(1)} disabled={page === 1} aria-label="Première page" title="Première page">
          <ChevronsLeft size={16} aria-hidden="true" />
        </button>
        <button type="button" className="pagination__btn" onClick={() => onPageChange(page - 1)} disabled={page === 1} aria-label="Page précédente" title="Page précédente">
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <span className="pagination__page">Page {page} / {pageCount}</span>
        <button type="button" className="pagination__btn" onClick={() => onPageChange(page + 1)} disabled={page === pageCount} aria-label="Page suivante" title="Page suivante">
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        <button type="button" className="pagination__btn" onClick={() => onPageChange(pageCount)} disabled={page === pageCount} aria-label="Dernière page" title="Dernière page">
          <ChevronsRight size={16} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
