import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  CameraPreuveModal,
  type PhotoPreuveItem,
} from '../CameraPreuveModal';
import {
  savApi,
  type EntrepriseEntrepotsItem,
} from '../../services/sav.api';
import { SkeletonPuces } from '../ui/Skeleton';
import { Bouton } from '../ui/Bouton';
import { Bandeau, ChampTexte } from '../ui/Elements';
import { CIBLE_TACTILE, couleurs, espace, rayon, tons, typo } from '../../theme';

export type DecisionSav = 'RETOUR' | 'REBUT';

export interface DonneesDecisionSav {
  motif: string;
  entrepotId: string | null;
  photos: PhotoPreuveItem[];
}

export const DONNEES_DECISION_VIDES: DonneesDecisionSav = {
  motif: '',
  entrepotId: null,
  photos: [],
};

const TEXTES: Record<
  DecisionSav,
  {
    motif: string;
    motifPlaceholder: string;
    entrepot: string;
    photos: string;
  }
> = {
  RETOUR: {
    motif: 'Motif du retour *',
    motifPlaceholder: "Décrivez l'état ou la raison du retour produit...",
    entrepot: "cochez l'entrepôt de retour (réintégration en stock) *",
    photos: "Photos d'état",
  },
  REBUT: {
    motif: 'Motif technique de mise au rebut *',
    motifPlaceholder:
      "Détaillez l'avarie irréparable ou le défaut de fabrication...",
    entrepot: "cochez l'entrepôt concerné *",
    photos: 'Photos du dommage',
  },
};

/** Clé d'un groupe d'entrepôts ('__sans__' pour ceux sans entreprise). */
function cleEntreprise(entreprise: EntrepriseEntrepotsItem): string {
  return entreprise.id ?? '__sans__';
}

/**
 * Contenu des anciens formulaires « Retour SAV » et « Rebut SAV », affiché
 * dans le suivi d'usage une fois la décision prise. Le numéro de série et la
 * position GPS sont ceux du suivi d'usage.
 */
export function FormulaireDecisionSav({
  decision,
  valeur,
  onChange,
}: {
  decision: DecisionSav;
  valeur: DonneesDecisionSav;
  onChange: (valeur: DonneesDecisionSav) => void;
}) {
  const textes = TEXTES[decision];
  const [entreprises, setEntreprises] = useState<EntrepriseEntrepotsItem[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [entrepriseCle, setEntrepriseCle] = useState<string | null>(null);
  const [cameraVisible, setCameraVisible] = useState(false);

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur(null);
    try {
      setEntreprises(await savApi.listerEntreprisesEntrepots());
    } catch (err: unknown) {
      setErreur(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les entreprises et leurs entrepôts.',
      );
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  const entrepriseSelectionnee = useMemo(
    () => entreprises.find((e) => cleEntreprise(e) === entrepriseCle) ?? null,
    [entreprises, entrepriseCle],
  );

  const maj = (partiel: Partial<DonneesDecisionSav>) =>
    onChange({ ...valeur, ...partiel });

  // Styles d'accent (orange pour le retour, rouge pour le rebut) précalculés.
  const accent = ACCENTS[decision];

  return (
    <View style={[styles.bloc, accent.bloc]}>
      <View style={styles.enTete}>
        <View style={[styles.enTetePoint, accent.plein]} />
        <Text style={[styles.enTeteTexte, accent.texte]}>
          {decision === 'RETOUR' ? 'Retour' : 'Rebut'}
        </Text>
      </View>

      <ChampTexte
        libelle={textes.motif}
        multiline
        value={valeur.motif}
        onChangeText={(motif) => maj({ motif })}
        placeholder={textes.motifPlaceholder}
      />

      <Text style={styles.label}>Entreprise *</Text>
      {chargement ? (
        <SkeletonPuces nombre={4} libelle="Chargement des entreprises et entrepôts" />
      ) : erreur ? (
        <View style={styles.erreurBloc}>
          <Bandeau ton="danger" message={erreur} />
          <Bouton
            titre="Réessayer"
            variante="secondaire"
            taille="compact"
            onPress={() => void charger()}
            style={styles.boutonGauche}
          />
        </View>
      ) : entreprises.length === 0 ? (
        <Text style={styles.muted}>Aucune entreprise enregistrée.</Text>
      ) : (
        <View style={styles.chipRow} accessibilityRole="radiogroup">
          {entreprises.map((entreprise) => {
            const cle = cleEntreprise(entreprise);
            const actif = cle === entrepriseCle;
            return (
              <Pressable
                key={cle}
                accessibilityRole="radio"
                accessibilityState={{ checked: actif }}
                accessibilityLabel={`${entreprise.nom}, ${entreprise.entrepots.length} entrepôt(s)`}
                hitSlop={4}
                onPress={() => {
                  setEntrepriseCle(cle);
                  // Un seul entrepôt : il est coché d'office.
                  maj({
                    entrepotId:
                      entreprise.entrepots.length === 1
                        ? entreprise.entrepots[0].id
                        : null,
                  });
                }}
                style={({ pressed }) => [
                  styles.chip,
                  actif && accent.actif,
                  pressed && styles.presse,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.chipText, actif && accent.texte]}
                >
                  {entreprise.nom} ({entreprise.entrepots.length})
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {entrepriseSelectionnee ? (
        <>
          <Text style={styles.label}>
            Entrepôts de {entrepriseSelectionnee.nom} — {textes.entrepot}
          </Text>
          {entrepriseSelectionnee.entrepots.length === 0 ? (
            <Text style={styles.muted}>
              Aucun entrepôt enregistré pour cette entreprise.
            </Text>
          ) : (
            <View style={styles.listeEntrepots}>
              {entrepriseSelectionnee.entrepots.map((entrepot) => {
                const coche = entrepot.id === valeur.entrepotId;
                return (
                  <Pressable
                    key={entrepot.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: coche }}
                    accessibilityLabel={entrepot.nom}
                    onPress={() => maj({ entrepotId: coche ? null : entrepot.id })}
                    style={({ pressed }) => [
                      styles.entrepotItem,
                      coche && accent.actif,
                      pressed && styles.presse,
                    ]}
                  >
                    <View style={[styles.checkbox, coche && accent.plein]}>
                      {coche ? <Text style={styles.checkboxCoche}>✓</Text> : null}
                    </View>
                    <View style={styles.entrepotTextes}>
                      <Text style={styles.entrepotNom} numberOfLines={1}>
                        {entrepot.nom}
                      </Text>
                      <Text style={styles.entrepotInfo} numberOfLines={1}>
                        {[entrepot.code, entrepot.region].filter(Boolean).join(' · ')}
                        {entrepot.is_default ? ' · par défaut' : ''}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      ) : null}

      <View style={styles.separateur} />

      <View style={styles.rowBetween}>
        <Text style={[styles.label, styles.labelFlexible]}>
          {textes.photos} ({valeur.photos.length}) *
        </Text>
        <Bouton
          titre="Prendre / Choisir photo"
          variante="secondaire"
          taille="compact"
          icone="📷"
          onPress={() => setCameraVisible(true)}
        />
      </View>
      {valeur.photos.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.photos}
        >
          {valeur.photos.map((p) => (
            <Image key={p.id} source={{ uri: p.uri }} style={styles.thumbnail} />
          ))}
        </ScrollView>
      ) : (
        <View style={styles.photosVides}>
          <Text style={styles.muted}>Aucune photo ajoutée.</Text>
        </View>
      )}

      <CameraPreuveModal
        visible={cameraVisible}
        photos={valeur.photos}
        onChangePhotos={(photos) => maj({ photos })}
        onClose={() => setCameraVisible(false)}
      />
    </View>
  );
}

/** Message d'erreur si les données de la décision sont incomplètes, sinon null. */
export function validerDecisionSav(
  decision: DecisionSav,
  valeur: DonneesDecisionSav,
): string | null {
  if (!valeur.motif.trim()) {
    return decision === 'RETOUR'
      ? 'Le motif du retour est obligatoire.'
      : 'Le motif technique de mise au rebut est obligatoire.';
  }
  if (!valeur.entrepotId) {
    return decision === 'RETOUR'
      ? "Veuillez sélectionner l'entreprise et cocher l'entrepôt de retour."
      : "Veuillez sélectionner l'entreprise et cocher l'entrepôt concerné.";
  }
  if (valeur.photos.length === 0) {
    return decision === 'RETOUR'
      ? "Veuillez capturer au moins une photo attestant de l'état du matériel."
      : 'Veuillez capturer au moins une photo montrant clairement la détérioration.';
  }
  return null;
}

/** Accents visuels par décision : orange (retour) et rouge (rebut). */
function creerAccent(couleur: string, fond: string, bordure: string, texte: string) {
  return StyleSheet.create({
    bloc: { borderColor: bordure, borderLeftColor: couleur },
    actif: { borderColor: couleur, backgroundColor: fond },
    plein: { borderColor: couleur, backgroundColor: couleur },
    texte: { color: texte },
  });
}

const ACCENTS: Record<DecisionSav, ReturnType<typeof creerAccent>> = {
  RETOUR: creerAccent(couleurs.orange, couleurs.orangeLueur, couleurs.orangePale, tons.marque.texte),
  REBUT: creerAccent(couleurs.dangerVif, couleurs.dangerFond, couleurs.dangerBordure, couleurs.danger),
};

const styles = StyleSheet.create({
  bloc: {
    borderWidth: 1,
    borderLeftWidth: 4,
    borderRadius: rayon.md,
    padding: espace.md + 2,
    gap: espace.md,
    marginTop: espace.xs,
    backgroundColor: couleurs.surface,
  },
  enTete: { flexDirection: 'row', alignItems: 'center', gap: espace.sm },
  enTetePoint: { width: 8, height: 8, borderRadius: 4, borderWidth: 0 },
  enTeteTexte: { ...typo.surtitre },
  label: { ...typo.etiquette },
  labelFlexible: { flex: 1 },
  erreurBloc: { gap: espace.sm },
  boutonGauche: { alignSelf: 'flex-start' },
  chipRow: { flexDirection: 'row', gap: espace.sm, flexWrap: 'wrap' },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: rayon.pilule,
    borderWidth: 1,
    borderColor: couleurs.bordureForte,
    backgroundColor: couleurs.surface,
    maxWidth: '100%',
  },
  chipText: { fontSize: 13, fontWeight: '600', color: couleurs.texteSecondaire },
  presse: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: espace.sm },
  muted: { ...typo.legende, fontStyle: 'italic' },
  separateur: { height: StyleSheet.hairlineWidth, backgroundColor: couleurs.bordure },
  photos: { gap: espace.sm },
  photosVides: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: couleurs.bordureForte,
    borderRadius: rayon.md,
    paddingVertical: espace.lg,
    alignItems: 'center',
    backgroundColor: couleurs.fond,
  },
  thumbnail: {
    width: 76,
    height: 76,
    borderRadius: rayon.md,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    backgroundColor: couleurs.surfaceDouce,
  },
  listeEntrepots: { gap: espace.sm },
  entrepotItem: {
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
  entrepotTextes: { flex: 1, gap: 2 },
  entrepotNom: { fontSize: 14, fontWeight: '700', color: couleurs.texte },
  entrepotInfo: { fontSize: 12, color: couleurs.texteDiscret },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: couleurs.texteDesactive,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.surface,
  },
  checkboxCoche: { color: couleurs.texteInverse, fontSize: 14, fontWeight: '800', lineHeight: 16 },
});
