import type { Produit } from '../../services/produits.api';

/** Découpe une saisie « PM1, PM2 » / une ligne par numéro en liste unique. */
export function separerNumerosSerie(texte: string): string[] {
  const vus = new Set<string>();
  return texte
    .split(/[\n,;]+/)
    .map((numero) => numero.trim())
    .filter((numero) => {
      const cle = numero.toLocaleLowerCase();
      if (!numero || vus.has(cle)) return false;
      vus.add(cle);
      return true;
    });
}

/** Ajoute un numéro de série scanné à la saisie, sans doublon. */
export function ajouterNumeroSerie(texte: string, numero: string): string {
  const liste = separerNumerosSerie(texte);
  if (liste.some((existant) => existant.toLocaleLowerCase() === numero.toLocaleLowerCase())) {
    return liste.join(', ');
  }
  return [...liste, numero].join(', ');
}

/** Avertissement pour une vente par agent : le foyer doit être en stock. */
export function avertissementVenteEnStock(produit: Produit): string | null {
  if (produit.codeQr?.statut === 'bloque') return 'Le QR code de ce foyer est bloqué.';
  if (produit.statut_stock && produit.statut_stock !== 'en_stock') {
    return 'Ce foyer n’est pas en stock : il ne peut pas être vendu par l’agent.';
  }
  return null;
}
