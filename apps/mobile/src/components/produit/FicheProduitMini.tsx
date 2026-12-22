import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { produitsApi, type Produit } from '../../services/produits.api';
import { Pastille } from '../ui/Elements';
import { couleurs, espace, rayon, tons, type Ton } from '../../theme';

/** Délai avant recherche, pour ne pas interroger l'API à chaque frappe. */
const DELAI_RECHERCHE_MS = 500;

const LIBELLES_STOCK: Record<string, string> = {
  en_attente: 'En attente',
  en_stock: 'En stock',
  bloque: 'Bloqué',
  distribue: 'Distribué / vendu',
  sous_garantie: 'Sous garantie',
  reforme: 'Réformé',
};

/** Ton de pastille associé à chaque statut de stock. */
const TONS_STOCK: Record<string, Ton> = {
  en_attente: 'alerte',
  en_stock: 'succes',
  bloque: 'danger',
  distribue: 'info',
  sous_garantie: 'info',
  reforme: 'neutre',
};

const cache = new Map<string, Promise<Produit | null>>();

/** Recherche exacte par numéro de série (tous statuts confondus). */
function chercherProduit(numeroSerie: string): Promise<Produit | null> {
  const cle = numeroSerie.toLocaleLowerCase();
  const existant = cache.get(cle);
  if (existant) return existant;
  const promesse = produitsApi
    .rechercher(numeroSerie, 'numero_serie')
    .then(
      (produits) =>
        produits.find((p) => p.numero_serie.toLocaleLowerCase() === cle) ?? null,
    )
    .catch((erreur: unknown) => {
      cache.delete(cle);
      const message = erreur instanceof Error ? erreur.message : '';
      if (/non trouv/i.test(message)) return null;
      throw erreur;
    });
  cache.set(cle, promesse);
  // Le cache ne sert qu'à éviter les appels répétés pendant la saisie.
  setTimeout(() => cache.delete(cle), 30_000);
  return promesse;
}

interface FicheProduitMiniProps {
  numeroSerie: string;
  /** Avertissement métier éventuel (ex. foyer déjà vendu). */
  avertissement?: (produit: Produit) => string | null;
}

/**
 * Petite fiche affichée sous le champ « numéro de série » dès que le produit
 * est reconnu (après un scan ou une saisie).
 */
export function FicheProduitMini({ numeroSerie, avertissement }: FicheProduitMiniProps) {
  const numero = numeroSerie.trim();
  const [produit, setProduit] = useState<Produit | null>(null);
  const [etat, setEtat] = useState<'vide' | 'chargement' | 'trouve' | 'absent' | 'erreur'>('vide');
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    setProduit(null);
    setErreur('');
    if (numero.length < 3) {
      setEtat('vide');
      return;
    }
    let actif = true;
    setEtat('chargement');
    const minuterie = setTimeout(() => {
      chercherProduit(numero)
        .then((resultat) => {
          if (!actif) return;
          setProduit(resultat);
          setEtat(resultat ? 'trouve' : 'absent');
        })
        .catch((e: unknown) => {
          if (!actif) return;
          setErreur(e instanceof Error ? e.message : 'Vérification impossible.');
          setEtat('erreur');
        });
    }, DELAI_RECHERCHE_MS);
    return () => {
      actif = false;
      clearTimeout(minuterie);
    };
  }, [numero]);

  if (etat === 'vide') return null;

  if (etat === 'chargement') {
    return (
      <View
        accessibilityLiveRegion="polite"
        style={[styles.carte, styles.neutre, styles.ligneChargement]}
      >
        <ActivityIndicator size="small" color={couleurs.orange} />
        <Text style={styles.texteNeutre} numberOfLines={2}>
          Vérification du produit {numero}…
        </Text>
      </View>
    );
  }

  if (etat === 'absent' || etat === 'erreur' || !produit) {
    return (
      <View
        accessibilityRole="alert"
        style={[styles.carte, styles.erreur, styles.ligneChargement]}
      >
        <View style={[styles.icone, styles.iconeErreur]}>
          <Text style={styles.iconeTexte}>!</Text>
        </View>
        <Text style={styles.texteErreur}>
          {etat === 'erreur'
            ? `${numero} : ${erreur}`
            : `Aucun produit ne correspond au numéro de série « ${numero} ».`}
        </Text>
      </View>
    );
  }

  const alerte = avertissement?.(produit) ?? null;
  const statutStock = produit.statut_stock
    ? LIBELLES_STOCK[produit.statut_stock] ?? produit.statut_stock
    : null;
  const lot = produit.reference_lot || produit.lotProduit?.code_lot;

  return (
    <View style={[styles.carte, alerte ? styles.alerte : styles.ok]}>
      <View style={styles.entete}>
        <View style={styles.enteteTextes}>
          <Text style={styles.numero} numberOfLines={1} selectable>
            {produit.numero_serie}
          </Text>
          <Text style={styles.modele} numberOfLines={1}>
            {produit.modele || 'Non renseigné'}
          </Text>
        </View>
        <Pastille
          libelle={alerte ? '⚠ Attention' : '✓ Produit reconnu'}
          ton={alerte ? 'alerte' : 'succes'}
        />
      </View>

      <View style={styles.details}>
        {!!lot && (
          <View style={styles.detail}>
            <Text style={styles.libelle}>Lot</Text>
            <Text style={styles.valeur} numberOfLines={1}>
              {lot}
            </Text>
          </View>
        )}
        {!!statutStock && (
          <View style={styles.detail}>
            <Text style={styles.libelle}>Stock</Text>
            <Pastille
              libelle={statutStock}
              ton={TONS_STOCK[produit.statut_stock ?? ''] ?? 'neutre'}
            />
          </View>
        )}
        {!!produit.codeQr?.statut && (
          <View style={styles.detail}>
            <Text style={styles.libelle}>QR code</Text>
            <Text style={styles.valeur} numberOfLines={1}>
              {produit.codeQr.statut}
            </Text>
          </View>
        )}
      </View>

      {alerte ? (
        <View accessibilityRole="alert" style={styles.alerteBloc}>
          <Text style={styles.texteAlerte}>{alerte}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  carte: {
    borderRadius: rayon.md,
    borderWidth: 1,
    padding: espace.md,
    gap: espace.sm + 2,
    marginTop: espace.xs,
  },
  neutre: { borderColor: couleurs.bordure, backgroundColor: couleurs.surfaceDouce },
  ok: { borderColor: tons.succes.bordure, backgroundColor: tons.succes.fond },
  alerte: { borderColor: tons.alerte.bordure, backgroundColor: tons.alerte.fond },
  erreur: { borderColor: tons.danger.bordure, backgroundColor: tons.danger.fond },
  ligneChargement: { flexDirection: 'row', alignItems: 'center', gap: espace.sm + 2 },
  icone: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconeErreur: { backgroundColor: couleurs.danger },
  iconeTexte: { color: couleurs.texteInverse, fontSize: 12, fontWeight: '800' },
  entete: { flexDirection: 'row', alignItems: 'center', gap: espace.sm },
  enteteTextes: { flex: 1, gap: 1 },
  numero: { fontSize: 15, fontWeight: '800', letterSpacing: 0.3, color: couleurs.texte },
  modele: { fontSize: 13, color: couleurs.texteSecondaire },
  details: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espace.sm,
    paddingTop: espace.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: couleurs.bordureForte,
  },
  detail: {
    flexGrow: 1,
    minWidth: '30%',
    gap: espace.xs,
  },
  libelle: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: couleurs.texteDiscret,
  },
  valeur: { fontSize: 13, fontWeight: '600', color: couleurs.texte },
  texteNeutre: { flex: 1, fontSize: 13, color: couleurs.texteSecondaire },
  texteErreur: { flex: 1, fontSize: 13, lineHeight: 18, color: couleurs.danger },
  alerteBloc: {
    borderRadius: rayon.sm,
    backgroundColor: couleurs.surface,
    borderWidth: 1,
    borderColor: tons.alerte.bordure,
    paddingHorizontal: espace.sm + 2,
    paddingVertical: espace.sm,
  },
  texteAlerte: { fontSize: 12.5, lineHeight: 18, color: couleurs.alerte, fontWeight: '600' },
});
