import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Remonte en haut de page à chaque changement de page ou de section, pour ne
 * pas arriver au milieu (ou en bas) du nouveau contenu.
 */
export default function ScrollToTop() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  return null;
}
