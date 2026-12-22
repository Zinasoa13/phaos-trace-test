import React, { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  savApi,
  type EligibiliteRemplacement,
  type ProduitRemplacementOption,
  type RebutARemplacer,
} from '../../services/sav.api';
import { ScanProduitInline } from '../produit/ScanProduitInline';
import { Bandeau, ChampTexte, Pastille } from '../ui/Elements';
import { SkeletonListe } from '../ui/Skeleton';
import { CIBLE_TACTILE, couleurs, espace, rayon, tons, typo } from '../../theme';

/** Délai avant interrogation de l'API pendant la saisie. */
const DELAI_MS = 500;

export interface DonneesRemplacementSav {
  motif: string;
  nouveau: ProduitRemplacementOption | null;
  /** Saisie libre du prix (hors garantie uniquement). */
  prix: string;
  /** Éligibilité du produit à remplacer, vérifiée par le serveur. */
  eligibilite: EligibiliteRemplacement | null;
}

export const DONNEES_REMPLACEMENT_VIDES: DonneesRemplacementSav = {
  motif: '',
  nouveau: null,
  prix: '',
  eligibilite: null,
};

function formaterDate(valeur: string | null | undefined): string {
  if (!valeur) return '—';
  const date = new Date(valeur);
  return Number.isNaN(date.getTime())
    ? valeur
    : date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formaterPrix(valeur: number | null | undefined): string | null {
  return typeof valeur === 'number' && Number.isFinite(valeur)
    ? `${valeur.toLocaleString('fr-FR')} Ar`
    : null;
}

/** Prix saisi converti en nombre (espaces et virgule tolérés), sinon null. */
export function lirePrix(saisie: string): number | null {
  const nettoye = saisie.replace(/[\s  ]/g, '').replace(',', '.');
  if (!nettoye) return null;
  const nombre = Number(nettoye);
  return Number.isFinite(nombre) && nombre >= 0 ? nombre : null;
}

/**
 * Remplacement SAV, dans le suivi d'usage. Règle métier : seul un produit
 * ENREGISTRÉ AU REBUT peut être remplacé, une seule fois, pour le ménage ou
 * l'acheteur qui en était équipé.
 *
 * 1. Vérification du produit à remplacer (rebut, garantie à la date du rebut).
 * 2. Prix affiché seulement si le produit était hors garantie.
 * 3. Choix ou scan du produit neuf en stock, puis motif.
 */
export function FormulaireRemplacementSav({
  numeroSerie,
  valeur,
  onChange,
  onChoisirRebut,
}: {
  numeroSerie: string;
  valeur: DonneesRemplacementSav;
  onChange: Dispatch<SetStateAction<DonneesRemplacementSav>>;
  /** Sélectionne un produit rebuté (et son foyer) comme produit à remplacer. */
  onChoisirRebut: (rebut: RebutARemplacer) => void;
}) {
  const numero = numeroSerie.trim();

  // 1. Éligibilité du produit à remplacer.
  const [verification, setVerification] = useState(false);
  const [erreurVerification, setErreurVerification] = useState<string | null>(null);
  const [infosAncien, setInfosAncien] = useState<{
    modele: string | null;
    date_attribution: string | null;
    duree: number | null;
    prix_indicatif: number | null;
  } | null>(null);

  useEffect(() => {
    onChange((v) => ({ ...v, eligibilite: null }));
    setInfosAncien(null);
    setErreurVerification(null);
    if (numero.length < 3) {
      setVerification(false);
      return;
    }
    let actif = true;
    setVerification(true);
    const minuterie = setTimeout(() => {
      savApi
        .obtenirGarantieParNumeroSerie(numero)
        .then((infos) => {
          if (!actif) return;
          const prixIndicatif = infos.produit.prix_indicatif ?? null;
          setInfosAncien({
            modele: infos.produit.modele,
            date_attribution: infos.date_attribution ?? null,
            duree: infos.duree_garantie_jours ?? null,
            prix_indicatif: prixIndicatif,
          });
          const eligibilite = infos.remplacement ?? null;
          onChange((v) => ({
            ...v,
            eligibilite,
            // Pré-remplissage avec le prix indicatif du modèle (modifiable).
            prix:
              eligibilite && !eligibilite.sous_garantie && !v.prix && prixIndicatif !== null
                ? String(prixIndicatif)
                : v.prix,
          }));
        })
        .catch((err: unknown) => {
          if (actif) {
            setErreurVerification(
              err instanceof Error ? err.message : 'Vérification du produit impossible.',
            );
          }
        })
        .finally(() => {
          if (actif) setVerification(false);
        });
    }, DELAI_MS);
    return () => {
      actif = false;
      clearTimeout(minuterie);
    };
  }, [numero, onChange]);

  // Rebuts en attente de remplacement (mise en évidence de la règle).
  const [rechercheRebut, setRechercheRebut] = useState('');
  const [rebuts, setRebuts] = useState<RebutARemplacer[]>([]);
  const [chargementRebuts, setChargementRebuts] = useState(true);
  const [erreurRebuts, setErreurRebuts] = useState<string | null>(null);
  const afficherRebuts = !valeur.eligibilite?.eligible && !verification;

  useEffect(() => {
    if (!afficherRebuts) return;
    const controleur = new AbortController();
    setChargementRebuts(true);
    const minuterie = setTimeout(() => {
      savApi
        .listerRebutsARemplacer({ search: rechercheRebut, signal: controleur.signal })
        .then((liste) => {
          setRebuts(liste);
          setErreurRebuts(null);
        })
        .catch((err: unknown) => {
          if (controleur.signal.aborted) return;
          setErreurRebuts(err instanceof Error ? err.message : 'Chargement des rebuts impossible.');
        })
        .finally(() => {
          if (!controleur.signal.aborted) setChargementRebuts(false);
        });
    }, DELAI_MS);
    return () => {
      controleur.abort();
      clearTimeout(minuterie);
    };
  }, [afficherRebuts, rechercheRebut]);

  // 3. Produits neufs disponibles.
  const [recherche, setRecherche] = useState('');
  const [produits, setProduits] = useState<ProduitRemplacementOption[]>([]);
  const [chargementProduits, setChargementProduits] = useState(true);
  const [erreurProduits, setErreurProduits] = useState<string | null>(null);
  const eligible = !!valeur.eligibilite?.eligible;

  useEffect(() => {
    if (!eligible) return;
    const controleur = new AbortController();
    setChargementProduits(true);
    const minuterie = setTimeout(() => {
      savApi
        .listerProduitsRemplacement({ search: recherche, signal: controleur.signal })
        .then((liste) => {
          setProduits(liste);
          setErreurProduits(null);
          // Scan / saisie exacte : sélection directe.
          const exact = liste.find(
            (p) =>
              p.numero_serie.toUpperCase() === recherche.trim().toUpperCase() ||
              (!!p.code_qr && p.code_qr === recherche.trim()),
          );
          if (exact) onChange((v) => ({ ...v, nouveau: exact }));
        })
        .catch((err: unknown) => {
          if (controleur.signal.aborted) return;
          setErreurProduits(
            err instanceof Error ? err.message : 'Chargement des produits disponibles impossible.',
          );
        })
        .finally(() => {
          if (!controleur.signal.aborted) setChargementProduits(false);
        });
    }, DELAI_MS);
    return () => {
      controleur.abort();
      clearTimeout(minuterie);
    };
  }, [eligible, recherche, onChange]);

  const eligibilite = valeur.eligibilite;
  const sousGarantie = !!eligibilite?.sous_garantie;

  return (
    <View style={styles.bloc}>
      <View style={styles.enTete}>
        <View style={styles.enTetePoint} />
        <Text style={styles.enTeteTexte}>Remplacement</Text>
      </View>

      <Bandeau
        ton="info"
        titre="Règle : produits au rebut uniquement"
        message="Seul un produit déjà enregistré au rebut peut être remplacé, une seule fois, pour le ménage ou l’acheteur qui en était équipé. Enregistrez d’abord le rebut si nécessaire."
      />

      {/* 1. Produit à remplacer */}
      <Text style={styles.sousTitre}>1. Produit à remplacer</Text>
      {numero.length < 3 ? (
        <Text style={styles.muted}>
          Scannez ou saisissez le numéro de série à l’étape 1, ou choisissez un produit au rebut
          ci-dessous.
        </Text>
      ) : verification ? (
        <View style={styles.ligneChargement} accessibilityRole="progressbar">
          <ActivityIndicator size="small" color={couleurs.teal} />
          <Text style={styles.muted}>Vérification du rebut et de la garantie…</Text>
        </View>
      ) : erreurVerification ? (
        <Bandeau ton="danger" message={erreurVerification} />
      ) : eligibilite && !eligibilite.eligible ? (
        <Bandeau ton="danger" titre="Remplacement impossible" message={eligibilite.raison ?? ''} />
      ) : eligibilite ? (
        <View style={styles.carteAncien}>
          <View style={styles.ligneEntre}>
            <Text style={styles.ancienTitre} numberOfLines={1}>
              {numero}
              {infosAncien?.modele ? ` — ${infosAncien.modele}` : ''}
            </Text>
            <Pastille libelle="Au rebut" ton="danger" />
          </View>
          <Text style={styles.ligne}>
            Rebut du {formaterDate(eligibilite.rebut?.date_rebut)}
            {eligibilite.rebut?.motif ? ` · ${eligibilite.rebut.motif}` : ''}
          </Text>
          <Text style={styles.ligne}>
            Attribué le {formaterDate(infosAncien?.date_attribution)}
            {infosAncien?.duree ? ` · garantie de ${infosAncien.duree} jours` : ''}
            {eligibilite.garantie
              ? ` (jusqu’au ${formaterDate(eligibilite.garantie.date_expiration)})`
              : ' (aucune garantie activée)'}
          </Text>
          <View style={[styles.garantie, sousGarantie ? styles.garantieOk : styles.garantieHors]}>
            <Text style={sousGarantie ? styles.garantieOkTexte : styles.garantieHorsTexte}>
              {sousGarantie
                ? '✓ Sous garantie à la date du rebut : remplacement sans frais.'
                : '! Hors garantie à la date du rebut : remplacement facturé.'}
            </Text>
          </View>
        </View>
      ) : null}

      {afficherRebuts ? (
        <View style={styles.sousBloc}>
          <Text style={styles.label}>Produits au rebut en attente de remplacement</Text>
          <TextInput
            style={styles.input}
            value={rechercheRebut}
            onChangeText={setRechercheRebut}
            placeholder="Rechercher : n° de série, modèle, ménage…"
            placeholderTextColor={couleurs.texteDesactive}
            accessibilityLabel="Rechercher un produit au rebut"
          />
          {chargementRebuts ? (
            <SkeletonListe lignes={2} sousLignes={1} libelle="Chargement des rebuts" />
          ) : erreurRebuts ? (
            <Bandeau ton="danger" message={erreurRebuts} />
          ) : rebuts.length === 0 ? (
            <Text style={styles.muted}>Aucun produit au rebut en attente de remplacement.</Text>
          ) : (
            <View style={styles.liste}>
              {rebuts.map((rebut) => (
                <Pressable
                  key={rebut.produit_id}
                  accessibilityRole="button"
                  accessibilityLabel={`Remplacer ${rebut.numero_serie}${rebut.beneficiaire_nom ? `, ${rebut.beneficiaire_nom}` : ''}`}
                  onPress={() => onChoisirRebut(rebut)}
                  style={({ pressed }) => [styles.item, pressed && styles.presse]}
                >
                  <View style={styles.itemTextes}>
                    <Text style={styles.itemTitre} numberOfLines={1}>
                      {rebut.numero_serie} — {rebut.modele}
                    </Text>
                    <Text style={styles.itemInfo} numberOfLines={1}>
                      {rebut.beneficiaire_nom
                        ? `${rebut.type_beneficiaire === 'ACHETEUR' ? 'Acheteur' : 'Ménage'} : ${rebut.beneficiaire_nom}`
                        : 'Foyer non identifié'}
                      {' · rebut du '}
                      {formaterDate(rebut.date_rebut)}
                    </Text>
                  </View>
                  <Pastille
                    libelle={rebut.sous_garantie ? 'Garantie' : 'Hors gar.'}
                    ton={rebut.sous_garantie ? 'succes' : 'alerte'}
                  />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ) : null}

      {eligible ? (
        <>
          {/* 2. Prix si hors garantie */}
          {!sousGarantie ? (
            <ChampTexte
              libelle="Prix du produit de remplacement (Ar) *"
              aide={
                formaterPrix(infosAncien?.prix_indicatif)
                  ? `Prix indicatif du modèle : ${formaterPrix(infosAncien?.prix_indicatif)} — modifiable.`
                  : 'Aucun prix indicatif pour ce modèle : saisissez le prix appliqué.'
              }
              keyboardType="numeric"
              value={valeur.prix}
              onChangeText={(prix) => onChange((v) => ({ ...v, prix }))}
              placeholder="ex : 25000"
            />
          ) : null}

          {/* 3. Produit neuf */}
          <Text style={styles.sousTitre}>2. Produit de remplacement (en stock)</Text>
          <ScanProduitInline onNumeroSerie={setRecherche} />
          <TextInput
            style={styles.input}
            value={recherche}
            onChangeText={setRecherche}
            placeholder="N° de série, modèle ou code QR"
            placeholderTextColor={couleurs.texteDesactive}
            autoCapitalize="characters"
            accessibilityLabel="Rechercher le produit de remplacement"
          />
          {chargementProduits ? (
            <SkeletonListe lignes={3} sousLignes={1} libelle="Chargement des produits en stock" />
          ) : erreurProduits ? (
            <Bandeau ton="danger" message={erreurProduits} />
          ) : produits.length === 0 ? (
            <Text style={styles.muted}>
              Aucun produit disponible (en stock, conforme, QR actif et jamais attribué).
            </Text>
          ) : (
            <View style={styles.liste} accessibilityRole="radiogroup">
              {produits.map((produit) => {
                const actif = valeur.nouveau?.id === produit.id;
                return (
                  <Pressable
                    key={produit.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: actif }}
                    accessibilityLabel={`${produit.numero_serie}, ${produit.modele}`}
                    onPress={() => onChange((v) => ({ ...v, nouveau: actif ? null : produit }))}
                    style={({ pressed }) => [styles.item, actif && styles.itemActif, pressed && styles.presse]}
                  >
                    <View style={[styles.radio, actif && styles.radioActif]}>
                      {actif ? <View style={styles.radioPoint} /> : null}
                    </View>
                    <View style={styles.itemTextes}>
                      <Text style={styles.itemTitre} numberOfLines={1}>
                        {produit.numero_serie} — {produit.modele}
                        {produit.combustible ? ` + ${produit.combustible}` : ''}
                      </Text>
                      <Text style={styles.itemInfo} numberOfLines={1}>
                        {produit.entrepot?.nom ?? 'Entrepôt inconnu'}
                        {formaterPrix(produit.prix_indicatif) ? ` · ${formaterPrix(produit.prix_indicatif)}` : ''}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          <ChampTexte
            libelle="Motif du remplacement *"
            multiline
            value={valeur.motif}
            onChangeText={(motif) => onChange((v) => ({ ...v, motif }))}
            placeholder="ex : foyer cassé mis au rebut, remplacement du ménage…"
          />
        </>
      ) : null}
    </View>
  );
}

/** Message d'erreur si le remplacement est incomplet, sinon null. */
export function validerRemplacementSav(valeur: DonneesRemplacementSav): string | null {
  if (!valeur.eligibilite) {
    return 'Vérification du produit à remplacer en cours ou impossible : réessayez.';
  }
  if (!valeur.eligibilite.eligible) {
    return valeur.eligibilite.raison ?? 'Ce produit ne peut pas être remplacé.';
  }
  if (!valeur.eligibilite.sous_garantie && lirePrix(valeur.prix) === null) {
    return 'Produit hors garantie : renseignez un prix valide pour le remplacement.';
  }
  if (!valeur.nouveau) return 'Choisissez ou scannez le produit de remplacement en stock.';
  if (!valeur.motif.trim()) return 'Le motif du remplacement est obligatoire.';
  return null;
}

const styles = StyleSheet.create({
  bloc: {
    borderWidth: 1,
    borderLeftWidth: 4,
    borderColor: '#99F6E4',
    borderLeftColor: couleurs.teal,
    borderRadius: rayon.md,
    padding: espace.md + 2,
    gap: espace.md,
    marginTop: espace.xs,
    backgroundColor: couleurs.surface,
  },
  enTete: { flexDirection: 'row', alignItems: 'center', gap: espace.sm },
  enTetePoint: { width: 8, height: 8, borderRadius: 4, backgroundColor: couleurs.teal },
  enTeteTexte: { ...typo.surtitre, color: couleurs.teal },
  sousTitre: { ...typo.corpsFort, fontSize: 14 },
  sousBloc: { gap: espace.sm },
  label: { ...typo.etiquette },
  muted: { ...typo.legende, color: couleurs.texteSecondaire, lineHeight: 19 },
  ligneChargement: { flexDirection: 'row', alignItems: 'center', gap: espace.sm },
  carteAncien: {
    gap: espace.xs + 2,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: rayon.md,
    padding: espace.md,
    backgroundColor: couleurs.fond,
  },
  ligneEntre: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espace.sm },
  ancienTitre: { flex: 1, fontSize: 14, fontWeight: '700', color: couleurs.texte },
  ligne: { fontSize: 12.5, lineHeight: 18, color: couleurs.texteSecondaire },
  garantie: { borderWidth: 1, borderRadius: rayon.sm, paddingHorizontal: espace.sm + 2, paddingVertical: espace.sm },
  garantieOk: { backgroundColor: tons.succes.fond, borderColor: tons.succes.bordure },
  garantieHors: { backgroundColor: tons.alerte.fond, borderColor: tons.alerte.bordure },
  garantieOkTexte: { fontSize: 13, fontWeight: '700', color: couleurs.succes },
  garantieHorsTexte: { fontSize: 13, fontWeight: '700', color: couleurs.alerte },
  input: {
    minHeight: CIBLE_TACTILE,
    borderWidth: 1,
    borderColor: couleurs.bordureForte,
    borderRadius: rayon.md,
    paddingHorizontal: 14,
    fontSize: 14.5,
    color: couleurs.texte,
    backgroundColor: couleurs.surface,
  },
  liste: { gap: espace.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    minHeight: CIBLE_TACTILE + 8,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: rayon.md,
    paddingHorizontal: espace.md,
    paddingVertical: espace.sm + 2,
    backgroundColor: couleurs.fond,
  },
  itemActif: { borderColor: couleurs.teal, backgroundColor: couleurs.tealFond },
  itemTextes: { flex: 1, gap: 2 },
  itemTitre: { fontSize: 14, fontWeight: '700', color: couleurs.texte },
  itemInfo: { fontSize: 12, color: couleurs.texteDiscret },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: couleurs.texteDesactive,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.surface,
  },
  radioActif: { borderColor: couleurs.teal },
  radioPoint: { width: 10, height: 10, borderRadius: 5, backgroundColor: couleurs.teal },
  presse: { opacity: 0.88, transform: [{ scale: 0.985 }] },
});
