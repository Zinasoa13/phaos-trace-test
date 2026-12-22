import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  savApi,
  type BeneficiaireSuiviOption,
  type TypeBeneficiaireSuivi,
} from '../../services/sav.api';
import { SkeletonListe } from '../ui/Skeleton';
import { Bouton } from '../ui/Bouton';
import { Bandeau, EtatVide, Pastille } from '../ui/Elements';
import { CIBLE_TACTILE, couleurs, espace, ombres, rayon, tons, typo } from '../../theme';

/** Nombre d'éléments chargés par tranche (2 000 ménages = 100 tranches). */
const TAILLE_TRANCHE = 20;
const DELAI_RECHERCHE_MS = 350;

const LIBELLES: Record<TypeBeneficiaireSuivi, { pluriel: string; vide: string; recherche: string }> = {
  MENAGE: {
    pluriel: 'ménages',
    vide: 'Aucun ménage équipé (distribution ou vente agent) trouvé.',
    recherche: 'Nom, téléphone, fokontany, n° de série…',
  },
  ACHETEUR: {
    pluriel: 'acheteurs',
    vide: 'Aucun acheteur (vente finale par revendeur) trouvé.',
    recherche: 'Nom, téléphone, adresse, revendeur, n° de série…',
  },
};

const ORIGINES: Record<BeneficiaireSuiviOption['origine'], string> = {
  DISTRIBUTION: 'Distribution',
  VENTE_AGENT: 'Vente agent',
  VENTE_REVENDEUR: 'Vente revendeur',
  REMPLACEMENT: 'Remplacement',
  AUTRE: 'Équipé',
};

function formaterDate(valeur: string | null): string | null {
  if (!valeur) return null;
  const date = new Date(valeur);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('fr-FR');
}

interface EtatListe {
  items: BeneficiaireSuiviOption[];
  total: number;
  page: number;
  aSuivre: boolean;
}

const LISTE_VIDE: EtatListe = { items: [], total: 0, page: 0, aSuivre: false };

/**
 * Choix du foyer suivi : « Ménages » (bénéficiaires équipés par distribution
 * ou vente agent) ou « Acheteurs » (clients finaux des revendeurs). La liste
 * vient de la base, par tranches de 20, avec recherche côté serveur.
 */
export function SelecteurBeneficiaireSuivi({
  valeur,
  onChange,
}: {
  valeur: BeneficiaireSuiviOption | null;
  onChange: (beneficiaire: BeneficiaireSuiviOption | null) => void;
}) {
  const [type, setType] = useState<TypeBeneficiaireSuivi | null>(valeur?.type ?? null);
  const [saisie, setSaisie] = useState('');
  const [recherche, setRecherche] = useState('');
  const [liste, setListe] = useState<EtatListe>(LISTE_VIDE);
  const [premierChargement, setPremierChargement] = useState(false);
  const [suiteEnCours, setSuiteEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [actualisation, setActualisation] = useState(0);
  // Ignore les réponses d'une recherche ou d'un type devenus obsolètes.
  const generation = useRef(0);

  useEffect(() => {
    const minuterie = setTimeout(() => setRecherche(saisie.trim()), DELAI_RECHERCHE_MS);
    return () => clearTimeout(minuterie);
  }, [saisie]);

  // Première tranche à chaque changement de type, de recherche ou actualisation.
  useEffect(() => {
    if (!type) return undefined;
    const numero = ++generation.current;
    const controleur = new AbortController();
    setPremierChargement(true);
    setErreur(null);
    setListe(LISTE_VIDE);
    savApi
      .listerBeneficiairesSuivi({
        type,
        search: recherche,
        page: 1,
        limit: TAILLE_TRANCHE,
        signal: controleur.signal,
      })
      .then((page) => {
        if (numero !== generation.current) return;
        setListe({ items: page.items, total: page.total, page: 1, aSuivre: page.a_suivre });
      })
      .catch((err: unknown) => {
        if (numero !== generation.current || controleur.signal.aborted) return;
        setErreur(err instanceof Error ? err.message : 'Chargement impossible.');
      })
      .finally(() => {
        if (numero === generation.current) setPremierChargement(false);
      });
    return () => controleur.abort();
  }, [type, recherche, actualisation]);

  const chargerTrancheSuivante = useCallback(async () => {
    if (!type || suiteEnCours || !liste.aSuivre) return;
    const numero = generation.current;
    setSuiteEnCours(true);
    setErreur(null);
    try {
      const page = await savApi.listerBeneficiairesSuivi({
        type,
        search: recherche,
        page: liste.page + 1,
        limit: TAILLE_TRANCHE,
      });
      if (numero !== generation.current) return;
      setListe((precedente) => {
        const dejaVus = new Set(precedente.items.map((b) => b.id));
        return {
          items: [...precedente.items, ...page.items.filter((b) => !dejaVus.has(b.id))],
          total: page.total,
          page: page.page,
          aSuivre: page.a_suivre,
        };
      });
    } catch (err: unknown) {
      if (numero === generation.current) {
        setErreur(err instanceof Error ? err.message : 'Chargement impossible.');
      }
    } finally {
      setSuiteEnCours(false);
    }
  }, [type, recherche, liste.aSuivre, liste.page, suiteEnCours]);

  const choisirType = (nouveau: TypeBeneficiaireSuivi) => {
    if (nouveau === type) return;
    setType(nouveau);
    setSaisie('');
    setRecherche('');
    if (valeur && valeur.type !== nouveau) onChange(null);
  };

  const libelles = type ? LIBELLES[type] : null;
  const restants = Math.max(0, liste.total - liste.items.length);

  return (
    <View style={styles.conteneur}>
      <View style={styles.segment} accessibilityRole="radiogroup">
        {(['MENAGE', 'ACHETEUR'] as const).map((t) => {
          const actif = type === t;
          return (
            <Pressable
              key={t}
              accessibilityRole="radio"
              accessibilityState={{ selected: actif, checked: actif }}
              onPress={() => choisirType(t)}
              style={({ pressed }) => [
                styles.segmentBtn,
                actif && styles.segmentBtnActif,
                pressed && styles.presse,
              ]}
            >
              <Text style={[styles.segmentTexte, actif && styles.segmentTexteActif]}>
                {t === 'MENAGE' ? 'Ménages' : 'Acheteurs'}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.segmentAide, actif && styles.segmentAideActif]}
              >
                {t === 'MENAGE' ? 'Distribution / vente agent' : 'Vente finale revendeur'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {valeur ? (
        <View style={styles.selection}>
          <View style={styles.selectionMarque}>
            <Text style={styles.selectionMarqueTexte}>✓</Text>
          </View>
          <View style={styles.selectionTextes}>
            <Text style={styles.selectionTitre}>
              {valeur.type === 'ACHETEUR' ? 'Acheteur sélectionné' : 'Ménage sélectionné'}
            </Text>
            <Text style={styles.selectionNom} numberOfLines={1}>
              {valeur.nom}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {[valeur.numero_serie && `Foyer ${valeur.numero_serie}`, valeur.telephone]
                .filter(Boolean)
                .join(' · ') || '—'}
            </Text>
          </View>
        </View>
      ) : null}

      {!type || !libelles ? (
        <View style={styles.invite}>
          <Text style={styles.muet}>
            Choisissez « Ménages » ou « Acheteurs » pour afficher la liste.
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.ligneRecherche}>
            <View style={styles.champRecherche}>
              <Text style={styles.loupe} accessibilityElementsHidden importantForAccessibility="no">
                ⌕
              </Text>
              <TextInput
                style={styles.input}
                value={saisie}
                onChangeText={setSaisie}
                placeholder={libelles.recherche}
                placeholderTextColor={couleurs.texteDesactive}
                autoCorrect={false}
                accessibilityLabel={`Rechercher des ${libelles.pluriel}`}
              />
            </View>
            <Bouton
              titre="Actualiser"
              variante="secondaire"
              taille="compact"
              onPress={() => setActualisation((n) => n + 1)}
              style={styles.actualiser}
            />
          </View>

          {!premierChargement && !erreur ? (
            <Text style={styles.compteur}>
              {liste.total === 0
                ? `0 ${libelles.pluriel}`
                : `${liste.items.length} affiché(s) sur ${liste.total} ${libelles.pluriel}`}
            </Text>
          ) : null}

          {erreur ? (
            <View style={styles.erreurBloc}>
              <Bandeau ton="danger" message={erreur} />
              <Bouton
                titre="Réessayer"
                variante="secondaire"
                taille="compact"
                onPress={() => setActualisation((n) => n + 1)}
                style={styles.boutonGauche}
              />
            </View>
          ) : null}

          {premierChargement ? (
            <SkeletonListe lignes={5} libelle={`Chargement des ${libelles.pluriel}`} />
          ) : liste.items.length === 0 && !erreur ? (
            <EtatVide
              icone="⌕"
              titre={recherche ? 'Aucun résultat pour cette recherche.' : libelles.vide}
            />
          ) : (
            <View style={styles.liste}>
              {liste.items.map((b) => {
                const actif = valeur?.id === b.id && valeur.type === b.type;
                const dernierSuivi = formaterDate(b.dernier_suivi);
                return (
                  <Pressable
                    key={`${b.type}-${b.id}`}
                    onPress={() => onChange(b)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: actif }}
                    style={({ pressed }) => [
                      styles.item,
                      actif && styles.itemActif,
                      pressed && styles.presse,
                    ]}
                  >
                    <View style={styles.itemEntete}>
                      <Text style={styles.nom} numberOfLines={1}>
                        {b.nom}
                      </Text>
                      <Pastille libelle={ORIGINES[b.origine]} ton="info" />
                    </View>
                    <Text style={styles.metaFort} numberOfLines={1}>
                      Foyer : {b.numero_serie ?? '—'}
                      {b.modele ? ` (${b.modele})` : ''}
                    </Text>
                    <Text style={styles.meta} numberOfLines={1}>
                      {[b.telephone, b.localite].filter(Boolean).join(' · ') || '—'}
                    </Text>
                    {b.revendeur ? (
                      <Text style={styles.meta} numberOfLines={1}>
                        Vendu par : {b.revendeur}
                      </Text>
                    ) : null}
                    <Pastille
                      libelle={dernierSuivi ? `Dernier suivi : ${dernierSuivi}` : 'Jamais suivi'}
                      ton={dernierSuivi ? 'succes' : 'neutre'}
                      style={styles.pastilleSuivi}
                    />
                  </Pressable>
                );
              })}
              {suiteEnCours ? (
                <SkeletonListe lignes={2} libelle="Chargement de la tranche suivante" />
              ) : liste.aSuivre ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void chargerTrancheSuivante()}
                  style={({ pressed }) => [styles.suite, pressed && styles.presse]}
                >
                  <Text style={styles.suiteTexte}>
                    Afficher {Math.min(TAILLE_TRANCHE, restants)} de plus ({restants} restant
                    {restants > 1 ? 's' : ''})
                  </Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: { gap: espace.md },
  segment: {
    flexDirection: 'row',
    gap: espace.xs,
    padding: espace.xs,
    borderRadius: rayon.md + 2,
    backgroundColor: couleurs.surfaceDouce,
    borderWidth: 1,
    borderColor: couleurs.bordure,
  },
  segmentBtn: {
    flex: 1,
    minHeight: CIBLE_TACTILE + 8,
    borderRadius: rayon.md - 2,
    paddingVertical: espace.sm,
    paddingHorizontal: espace.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActif: { backgroundColor: couleurs.encre, ...ombres.douce },
  segmentTexte: { fontSize: 14, fontWeight: '700', color: couleurs.texteSecondaire },
  segmentAide: { fontSize: 11, color: couleurs.texteDiscret, marginTop: 2 },
  segmentTexteActif: { color: couleurs.texteInverse },
  segmentAideActif: { color: couleurs.texteInverseDoux },
  presse: { opacity: 0.88, transform: [{ scale: 0.985 }] },
  selection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    borderWidth: 1,
    borderColor: couleurs.orangePale,
    borderLeftWidth: 4,
    borderLeftColor: couleurs.orange,
    backgroundColor: couleurs.orangeLueur,
    borderRadius: rayon.md,
    padding: espace.md,
  },
  selectionMarque: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: couleurs.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectionMarqueTexte: { color: couleurs.texteInverse, fontSize: 15, fontWeight: '800' },
  selectionTextes: { flex: 1, gap: 2 },
  selectionTitre: { ...typo.surtitre, fontSize: 10, letterSpacing: 1.2, color: tons.marque.texte },
  selectionNom: { ...typo.sousTitre, fontSize: 15 },
  invite: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: couleurs.bordureForte,
    borderRadius: rayon.md,
    backgroundColor: couleurs.fond,
    paddingVertical: espace.lg,
    paddingHorizontal: espace.md,
  },
  ligneRecherche: { flexDirection: 'row', alignItems: 'center', gap: espace.sm },
  champRecherche: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: CIBLE_TACTILE,
    borderWidth: 1,
    borderColor: couleurs.bordureForte,
    borderRadius: rayon.md,
    backgroundColor: couleurs.surface,
    paddingLeft: espace.md,
  },
  loupe: { fontSize: 18, color: couleurs.texteDiscret, marginRight: espace.xs },
  input: {
    flex: 1,
    minHeight: CIBLE_TACTILE - 2,
    paddingRight: espace.md,
    paddingVertical: espace.sm,
    fontSize: 14,
    color: couleurs.texte,
  },
  actualiser: { minHeight: CIBLE_TACTILE },
  compteur: { ...typo.legende, fontSize: 12, fontWeight: '600', marginLeft: espace.xxs },
  muet: { ...typo.legende, textAlign: 'center', fontStyle: 'italic' },
  erreurBloc: { gap: espace.sm },
  boutonGauche: { alignSelf: 'flex-start' },
  liste: { gap: espace.sm + 2 },
  item: {
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: rayon.md + 2,
    paddingHorizontal: espace.md + 2,
    paddingVertical: espace.md,
    gap: 3,
    minHeight: CIBLE_TACTILE,
    backgroundColor: couleurs.surface,
    ...ombres.douce,
  },
  itemActif: {
    borderColor: couleurs.orange,
    borderWidth: 1.5,
    backgroundColor: couleurs.orangeLueur,
  },
  itemEntete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espace.sm,
    marginBottom: 2,
  },
  nom: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: couleurs.texte },
  metaFort: { fontSize: 12.5, fontWeight: '600', color: couleurs.texteSecondaire },
  meta: { fontSize: 12.5, color: couleurs.texteDiscret },
  pastilleSuivi: { marginTop: espace.xs },
  suite: {
    minHeight: CIBLE_TACTILE,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: couleurs.orangeClair,
    backgroundColor: couleurs.orangeLueur,
    borderRadius: rayon.md,
    paddingVertical: espace.md,
    paddingHorizontal: espace.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suiteTexte: { color: tons.marque.texte, fontSize: 13.5, fontWeight: '700', textAlign: 'center' },
});
