import SyncStatusBanner from '../../components/SyncStatusBanner';
import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useGeolocation } from '../../hooks/useGeolocation';
import { estAgentTerrainPhaos } from '../../navigation/roleRoutes';
import {
  savApi,
  type CategorieSuiviUsage,
  type DetailIncidentSAV,
  type DetailUtilisationSAV,
  type BeneficiaireSuiviOption,
} from '../../services/sav.api';
import { SelecteurBeneficiaireSuivi } from '../../components/sav/SelecteurBeneficiaireSuivi';
import { SkeletonGroupe, Skeleton } from '../../components/ui/Skeleton';
import { useAuthStore } from '../../store/auth.store';
import { compresserImages } from '../../utils/imageCompression';
import { InfosGarantie } from '../../components/sav/InfosGarantie';
import { ScanProduitInline } from '../../components/produit/ScanProduitInline';
import {
  DONNEES_DECISION_VIDES,
  FormulaireDecisionSav,
  validerDecisionSav,
  type DecisionSav,
  type DonneesDecisionSav,
} from '../../components/sav/FormulaireDecisionSav';
import {
  DONNEES_REMPLACEMENT_VIDES,
  FormulaireRemplacementSav,
  lirePrix,
  validerRemplacementSav,
  type DonneesRemplacementSav,
} from '../../components/sav/FormulaireRemplacementSav';
import type { RebutARemplacer } from '../../services/sav.api';
import { Bouton } from '../../components/ui/Bouton';
import { Bandeau, Carte, EtatVide, Segment } from '../../components/ui/Elements';
import { CIBLE_TACTILE, couleurs, espace, ombres, rayon, tons, typo } from '../../theme';

/** Décision du suivi : retour, rebut ou remplacement d'un produit au rebut. */
type DecisionSuivi = DecisionSav | 'REMPLACEMENT';

const OPTIONS_DECISION: Array<{ value: DecisionSuivi; label: string }> = [
  { value: 'RETOUR', label: 'Retour' },
  { value: 'REBUT', label: 'Rebut' },
  { value: 'REMPLACEMENT', label: 'Remplacement' },
];

const OPTIONS_UTILISATION: Array<{
  value: DetailUtilisationSAV;
  label: string;
}> = [
  {
    value: 'utilise_regulierement_partiellement',
    label: 'Utilisé régulièrement / partiellement',
  },
  { value: 'mauvaises_pratiques', label: "Mauvaises pratiques d'usage" },
  { value: 'jamais_utilise', label: 'Jamais utilisé' },
];

const OPTIONS_INCIDENT: Array<{
  value: DetailIncidentSAV;
  label: string;
}> = [
  { value: 'casse', label: 'Casse' },
  { value: 'defaut_fabrication', label: 'Défaut de fabrication' },
  {
    value: 'inadaptation_marmites_locales',
    label: 'Inadaptation aux habitudes culinaires / marmites locales',
  },
  { value: 'poignee_desserree', label: 'Poignée desserrée' },
  { value: 'allumage_difficile', label: 'Allumage difficile' },
];

const OPTIONS_CATEGORIE: Array<{ valeur: CategorieSuiviUsage; libelle: string }> = [
  { valeur: 'utilisation', libelle: 'Utilisation' },
  { valeur: 'incident', libelle: 'Incident' },
];

const ETOILES = [1, 2, 3, 4, 5] as const;

/** En-tête numéroté d'une étape du formulaire. */
function EnTeteEtape({
  numero,
  titre,
  obligatoire = false,
  action,
}: {
  numero: number;
  titre: string;
  obligatoire?: boolean;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.etape}>
      <View style={styles.etapeNumero}>
        <Text style={styles.etapeNumeroTexte}>{numero}</Text>
      </View>
      <Text style={styles.etapeTitre} accessibilityRole="header">
        {titre}
        {obligatoire ? <Text style={styles.obligatoire}> *</Text> : null}
      </Text>
      {action}
    </View>
  );
}

/** Ligne d'option à choix unique (bouton radio). */
function OptionRadio({
  libelle,
  selectionne,
  onPress,
}: {
  libelle: string;
  selectionne: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selectionne, selected: selectionne }}
      accessibilityLabel={libelle}
      onPress={onPress}
      style={({ pressed }) => [
        styles.optionItem,
        selectionne && styles.optionItemSelected,
        pressed && styles.presse,
      ]}
    >
      <View style={[styles.radio, selectionne && styles.radioActif]}>
        {selectionne ? <View style={styles.radioPoint} /> : null}
      </View>
      <Text style={[styles.optionText, selectionne && styles.optionTextSelected]}>
        {libelle}
      </Text>
    </Pressable>
  );
}

export const SuiviUsageScreen: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const autorise = useMemo(
    () =>
      estAgentTerrainPhaos(
        user?.role?.nom,
        user?.type_agent,
        user?.sous_role,
      ),
    [user],
  );

  const {
    coordonnees,
    enChargement: gpsLoading,
    erreur: gpsError,
    rafraichirPosition,
  } = useGeolocation();

  const [beneficiaire, setBeneficiaire] =
    useState<BeneficiaireSuiviOption | null>(null);
  const [numeroSerie, setNumeroSerie] = useState('');

  const [sensibilisationRealisee, setSensibilisationRealisee] = useState(false);
  const [categorieSuivi, setCategorieSuivi] =
    useState<CategorieSuiviUsage>('utilisation');
  const [detailUtilisation, setDetailUtilisation] =
    useState<DetailUtilisationSAV>('utilise_regulierement_partiellement');
  const [detailIncident, setDetailIncident] =
    useState<DetailIncidentSAV>('casse');
  const [satisfactionEtoiles, setSatisfactionEtoiles] = useState<number>(5);
  const [decision, setDecision] = useState<DecisionSuivi | null>(null);
  const [donneesDecision, setDonneesDecision] =
    useState<DonneesDecisionSav>(DONNEES_DECISION_VIDES);
  const [donneesRemplacement, setDonneesRemplacement] =
    useState<DonneesRemplacementSav>(DONNEES_REMPLACEMENT_VIDES);
  // Retour / rebut déjà enregistré pour ce produit lors d'une tentative
  // précédente (si le suivi d'usage a échoué ensuite) : on ne le recrée pas.
  const decisionEnregistree = useRef<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);

  if (!autorise) {
    return (
      <View style={styles.blockedContainer}>
        <Carte style={styles.blockedCarte}>
          <EtatVide
            icone="🔒"
            titre="Accès restreint — Profil PHAOS"
            message="Seul un Agent terrain simple sous profil PHAOS peut enregistrer un suivi d’usage SAV."
          />
        </Carte>
      </View>
    );
  }

  const handleSelectBeneficiaire = (b: BeneficiaireSuiviOption | null) => {
    setBeneficiaire(b);
    setNumeroSerie(b?.numero_serie ?? '');
  };

  /** Produit au rebut choisi dans le remplacement : il devient le foyer suivi. */
  const handleChoisirRebut = (rebut: RebutARemplacer) => {
    setErreur(null);
    setNumeroSerie(rebut.numero_serie);
    if (rebut.beneficiaire_id && rebut.type_beneficiaire) {
      setBeneficiaire({
        id: rebut.beneficiaire_id,
        type: rebut.type_beneficiaire,
        nom: rebut.beneficiaire_nom ?? '',
        telephone: null,
        localite: null,
        produit_id: rebut.produit_id,
        numero_serie: rebut.numero_serie,
        modele: rebut.modele,
        origine: 'AUTRE',
        revendeur: null,
        date: null,
        dernier_suivi: null,
      });
    } else {
      setErreur(
        'Le foyer équipé de ce produit n’a pas été retrouvé : sélectionnez le ménage ou l’acheteur à l’étape 1.',
      );
    }
  };

  const handleSoumettre = async () => {
    setErreur(null);
    setSucces(null);

    if (!beneficiaire) {
      setErreur('Veuillez sélectionner le ménage ou l’acheteur suivi.');
      return;
    }
    if (!beneficiaire.produit_id && !numeroSerie.trim()) {
      setErreur('Veuillez renseigner le numéro de série du foyer.');
      return;
    }
    if (decision) {
      if (!numeroSerie.trim()) {
        setErreur(
          decision === 'REMPLACEMENT'
            ? 'Le numéro de série du produit à remplacer est requis.'
            : 'Le numéro de série du produit est requis pour un retour ou un rebut.',
        );
        return;
      }
      const erreurDecision =
        decision === 'REMPLACEMENT'
          ? validerRemplacementSav(donneesRemplacement)
          : validerDecisionSav(decision, donneesDecision);
      if (erreurDecision) {
        setErreur(erreurDecision);
        return;
      }
    }

    let position = coordonnees;
    if (!position) {
      await rafraichirPosition();
      position = coordonnees;
    }
    if (!position) {
      setErreur(
        'Position GPS introuvable. Activez la géolocalisation et réessayez.',
      );
      return;
    }

    setSubmitting(true);
    let messageDecision: string | null = null;
    try {
      // 1. Décision prise : enregistrement du mouvement Retour / Rebut.
      const cleDecision = decision ? `${decision}:${numeroSerie.trim()}` : null;
      if (
        decision === 'REMPLACEMENT' &&
        donneesRemplacement.nouveau &&
        cleDecision !== decisionEnregistree.current
      ) {
        const sousGarantie = !!donneesRemplacement.eligibilite?.sous_garantie;
        const resRemplacement = await savApi.creerRemplacement({
          ancien_numero_serie: numeroSerie.trim(),
          nouveau_produit_id: donneesRemplacement.nouveau.id,
          type_beneficiaire: beneficiaire.type,
          menage_id: beneficiaire.type === 'MENAGE' ? beneficiaire.id : undefined,
          vente_id: beneficiaire.type === 'ACHETEUR' ? beneficiaire.id : undefined,
          motif: donneesRemplacement.motif.trim(),
          prix: sousGarantie ? undefined : lirePrix(donneesRemplacement.prix) ?? undefined,
          latitude: position.latitude,
          longitude: position.longitude,
        });
        decisionEnregistree.current = cleDecision;
        messageDecision = `${resRemplacement.message || 'Remplacement enregistré.'} Nouveau produit : ${donneesRemplacement.nouveau.numero_serie}.`;
      } else if (
        (decision === 'RETOUR' || decision === 'REBUT') &&
        donneesDecision.entrepotId &&
        cleDecision !== decisionEnregistree.current
      ) {
        const compressees = await compresserImages(donneesDecision.photos);
        const payloadDecision = {
          numero_serie: numeroSerie.trim(),
          motif: donneesDecision.motif.trim(),
          entrepot_id: donneesDecision.entrepotId,
          latitude: position.latitude,
          longitude: position.longitude,
          photos: compressees.map((p) => ({
            id: p.id,
            uri: p.uri,
            type_mime: p.type_mime,
          })),
        };
        const resDecision =
          decision === 'RETOUR'
            ? await savApi.creerRetour(payloadDecision)
            : await savApi.creerRebut(payloadDecision);
        decisionEnregistree.current = cleDecision;
        messageDecision =
          resDecision.message ||
          (decision === 'RETOUR'
            ? 'Retour produit SAV enregistré et réintégré en stock.'
            : 'Produit mis au rebut et bloqué définitivement.');
      }

      // 2. Suivi d'usage.
      const res = await savApi.creerSuiviUsage({
        // Le n° de série saisi / scanné prime sur le foyer proposé.
        produit_id:
          numeroSerie.trim() && numeroSerie.trim() !== beneficiaire.numero_serie
            ? undefined
            : beneficiaire.produit_id ?? undefined,
        numero_serie: numeroSerie.trim() || undefined,
        type_beneficiaire: beneficiaire.type,
        menage_id: beneficiaire.type === 'MENAGE' ? beneficiaire.id : undefined,
        vente_id: beneficiaire.type === 'ACHETEUR' ? beneficiaire.id : undefined,
        sensibilisation_realisee: sensibilisationRealisee,
        categorie_suivi: categorieSuivi,
        detail_utilisation:
          categorieSuivi === 'utilisation' ? detailUtilisation : undefined,
        detail_incident:
          categorieSuivi === 'incident' ? detailIncident : undefined,
        satisfaction_etoiles: satisfactionEtoiles,
        latitude: position.latitude,
        longitude: position.longitude,
        date_suivi: new Date().toISOString(),
      });

      const msg = [
        res.message || "Suivi d'usage SAV enregistré avec succès.",
        messageDecision,
      ]
        .filter(Boolean)
        .join('\n');
      setSucces(msg);
      Alert.alert("Suivi d'usage enregistré", msg);
      setDecision(null);
      setDonneesDecision(DONNEES_DECISION_VIDES);
      setDonneesRemplacement(DONNEES_REMPLACEMENT_VIDES);
      decisionEnregistree.current = null;
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Erreur lors de l'enregistrement du suivi d'usage.";
      setErreur(
        messageDecision
          ? `${messageDecision}\nMais le suivi d'usage n'a pas pu être enregistré : ${message}`
          : message,
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <SyncStatusBanner />
    <ScrollView
      style={styles.ecran}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.entete}>
        <Text style={styles.surtitre}>AGENT TERRAIN SIMPLE • SUIVI D&apos;USAGE</Text>
        <Text style={styles.title} accessibilityRole="header">
          Suivi d&apos;usage SAV
        </Text>
        <Text style={styles.subtitle}>
          Évaluez l&apos;utilisation du foyer chez le ménage bénéficiaire ou
          l&apos;acheteur, la sensibilisation et la satisfaction client.
        </Text>
      </View>

      {erreur ? <Bandeau ton="danger" message={erreur} /> : null}

      {succes ? <Bandeau ton="succes" message={succes} /> : null}

      <Carte style={styles.card}>
        <EnTeteEtape numero={1} titre="Ménage ou acheteur suivi" obligatoire />
        <SelecteurBeneficiaireSuivi
          valeur={beneficiaire}
          onChange={handleSelectBeneficiaire}
        />

        <View style={styles.separateur} />

        <Text style={styles.label}>Numéro de série du foyer</Text>
        <ScanProduitInline onNumeroSerie={setNumeroSerie} />
        <TextInput
          style={styles.input}
          value={numeroSerie}
          onChangeText={setNumeroSerie}
          placeholder="ex: PT-002-000077"
          placeholderTextColor={couleurs.texteDesactive}
          autoCapitalize="characters"
          accessibilityLabel="Numéro de série du foyer"
        />
        <InfosGarantie numeroSerie={numeroSerie} />
      </Carte>

      <Carte style={styles.card}>
        <EnTeteEtape numero={2} titre="Sensibilisation" />
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: sensibilisationRealisee }}
          onPress={() => setSensibilisationRealisee((prev) => !prev)}
          style={({ pressed }) => [
            styles.toggleBtn,
            sensibilisationRealisee && styles.toggleBtnActive,
            pressed && styles.presse,
          ]}
        >
          <View style={[styles.interrupteur, sensibilisationRealisee && styles.interrupteurActif]}>
            <View
              style={[
                styles.interrupteurBouton,
                sensibilisationRealisee && styles.interrupteurBoutonActif,
              ]}
            />
          </View>
          <Text
            style={[
              styles.toggleBtnText,
              sensibilisationRealisee && styles.toggleBtnTextActive,
            ]}
          >
            {sensibilisationRealisee
              ? '✓ Sensibilisation réalisée (Actif)'
              : 'Sensibilisation réalisée (Inactif — appuyer pour valider)'}
          </Text>
        </Pressable>
      </Carte>

      <Carte style={styles.card}>
        <EnTeteEtape numero={3} titre="Constat sur le terrain" obligatoire />
        <Segment
          options={OPTIONS_CATEGORIE}
          valeur={categorieSuivi}
          onChange={setCategorieSuivi}
        />

        {categorieSuivi === 'utilisation' ? (
          <View style={styles.options} accessibilityRole="radiogroup">
            {OPTIONS_UTILISATION.map((opt) => (
              <OptionRadio
                key={opt.value}
                libelle={opt.label}
                selectionne={detailUtilisation === opt.value}
                onPress={() => setDetailUtilisation(opt.value)}
              />
            ))}
          </View>
        ) : (
          <View style={styles.options} accessibilityRole="radiogroup">
            {OPTIONS_INCIDENT.map((opt) => (
              <OptionRadio
                key={opt.value}
                libelle={opt.label}
                selectionne={detailIncident === opt.value}
                onPress={() => setDetailIncident(opt.value)}
              />
            ))}
          </View>
        )}
      </Carte>

      <Carte style={styles.card}>
        <EnTeteEtape numero={4} titre="Décision prise" />
        <Text style={styles.muted}>
          Facultatif : choisissez Retour, Rebut ou Remplacement pour enregistrer
          le mouvement SAV avec ce suivi. Le remplacement est réservé aux
          produits déjà enregistrés au rebut.
        </Text>
        <View style={styles.segmentRow} accessibilityRole="radiogroup">
          {OPTIONS_DECISION.map((opt) => {
            const actif = decision === opt.value;
            return (
              <Pressable
                key={opt.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: actif, selected: actif }}
                accessibilityHint={actif ? 'Toucher à nouveau pour annuler' : undefined}
                onPress={() => {
                  // Toucher à nouveau la décision active l'annule.
                  setDecision(actif ? null : opt.value);
                  setDonneesDecision(DONNEES_DECISION_VIDES);
                  setDonneesRemplacement(DONNEES_REMPLACEMENT_VIDES);
                  decisionEnregistree.current = null;
                }}
                style={({ pressed }) => [
                  styles.segmentBtn,
                  actif &&
                    (opt.value === 'RETOUR'
                      ? styles.decisionRetourActive
                      : opt.value === 'REBUT'
                        ? styles.decisionRebutActive
                        : styles.decisionRemplacementActive),
                  pressed && styles.presse,
                ]}
              >
                <Text style={[styles.segmentText, actif && styles.segmentTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {decision === 'REMPLACEMENT' ? (
          <FormulaireRemplacementSav
            numeroSerie={numeroSerie}
            valeur={donneesRemplacement}
            onChange={setDonneesRemplacement}
            onChoisirRebut={handleChoisirRebut}
          />
        ) : decision ? (
          <FormulaireDecisionSav
            key={decision}
            decision={decision}
            valeur={donneesDecision}
            onChange={setDonneesDecision}
          />
        ) : null}
      </Carte>

      <Carte style={styles.card}>
        <EnTeteEtape numero={5} titre="Rating satisfaction client" obligatoire />
        <View style={styles.noteBloc}>
          <Text style={styles.noteValeur}>
            {satisfactionEtoiles}
            <Text style={styles.noteSur}>/5</Text>
          </Text>
          <View style={styles.starsRow} accessibilityRole="radiogroup">
            {ETOILES.map((star) => {
              const allumee = star <= satisfactionEtoiles;
              return (
                <Pressable
                  key={star}
                  accessibilityRole="radio"
                  accessibilityLabel={`${star} étoile${star > 1 ? 's' : ''} sur 5`}
                  accessibilityState={{ checked: star === satisfactionEtoiles }}
                  onPress={() => setSatisfactionEtoiles(star)}
                  hitSlop={2}
                  style={({ pressed }) => [styles.starBtn, pressed && styles.starBtnPresse]}
                >
                  <Text style={[styles.starText, allumee && styles.starTextActive]}>★</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Carte>

      <Carte style={styles.card}>
        <EnTeteEtape
          numero={6}
          titre="GPS certifié (auto)"
          action={
            <Bouton
              titre="Actualiser"
              variante="fantome"
              taille="compact"
              onPress={() => void rafraichirPosition()}
              accessibilityLabel="Actualiser la position GPS"
            />
          }
        />
        {gpsLoading ? (
          <SkeletonGroupe libelle="Acquisition de la position GPS">
            <Skeleton largeur="60%" hauteur={14} />
          </SkeletonGroupe>
        ) : coordonnees ? (
          <View style={styles.gpsBloc}>
            <View style={styles.gpsPoint} />
            <Text style={styles.gpsText} selectable>
              {coordonnees.latitude.toFixed(6)}, {coordonnees.longitude.toFixed(6)}
            </Text>
          </View>
        ) : (
          <Bandeau
            ton={gpsError ? 'danger' : 'info'}
            message={gpsError || 'Signal GPS en cours d’acquisition…'}
          />
        )}
      </Carte>

      <Bouton
        titre="Valider le suivi d'usage"
        chargement={submitting}
        onPress={() => void handleSoumettre()}
        pleineLargeur
        style={styles.submitBtn}
      />
    </ScrollView>
    </>
  );
};

export default SuiviUsageScreen;

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: couleurs.fond },
  container: {
    paddingHorizontal: espace.lg,
    paddingTop: espace.xl,
    paddingBottom: espace.xxxl + espace.sm,
    gap: espace.lg,
    backgroundColor: couleurs.fond,
  },
  blockedContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: espace.xxl,
    backgroundColor: couleurs.fond,
  },
  blockedCarte: { borderTopWidth: 3, borderTopColor: couleurs.danger },

  entete: { gap: espace.xs + 2, paddingHorizontal: espace.xs, marginBottom: espace.xs },
  surtitre: { ...typo.surtitre },
  title: { ...typo.affiche },
  subtitle: { fontSize: 14, lineHeight: 21, color: couleurs.texteSecondaire },

  card: { borderRadius: rayon.lg + 2, padding: espace.lg + 2, gap: espace.md + 2 },
  separateur: { height: StyleSheet.hairlineWidth, backgroundColor: couleurs.bordure, marginVertical: espace.xs },

  etape: { flexDirection: 'row', alignItems: 'center', gap: espace.md },
  etapeNumero: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: couleurs.encre,
    alignItems: 'center',
    justifyContent: 'center',
  },
  etapeNumeroTexte: { color: couleurs.texteInverse, fontSize: 13, fontWeight: '800' },
  etapeTitre: { ...typo.sousTitre, flex: 1 },
  obligatoire: { color: couleurs.orange },

  label: { ...typo.etiquette },
  input: {
    minHeight: CIBLE_TACTILE + 2,
    borderWidth: 1,
    borderColor: couleurs.bordureForte,
    borderRadius: rayon.md,
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: couleurs.texte,
    backgroundColor: couleurs.surface,
  },
  muted: { ...typo.legende, color: couleurs.texteSecondaire, lineHeight: 19 },
  presse: { opacity: 0.88, transform: [{ scale: 0.985 }] },

  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    minHeight: CIBLE_TACTILE + 8,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: rayon.md,
    paddingHorizontal: espace.md + 2,
    paddingVertical: espace.md,
    backgroundColor: couleurs.fond,
  },
  toggleBtnActive: { borderColor: tons.succes.bordure, backgroundColor: tons.succes.fond },
  toggleBtnText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '600', color: couleurs.texteSecondaire },
  toggleBtnTextActive: { color: couleurs.succes, fontWeight: '700' },
  interrupteur: {
    width: 44,
    height: 26,
    borderRadius: 13,
    padding: 3,
    backgroundColor: couleurs.bordureForte,
    justifyContent: 'center',
  },
  interrupteurActif: { backgroundColor: couleurs.succes },
  interrupteurBouton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: couleurs.surface,
    ...ombres.douce,
  },
  interrupteurBoutonActif: { alignSelf: 'flex-end' },

  options: { gap: espace.sm },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    minHeight: CIBLE_TACTILE + 4,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: rayon.md,
    paddingHorizontal: espace.md + 2,
    paddingVertical: espace.sm + 2,
    backgroundColor: couleurs.surface,
  },
  optionItemSelected: { borderColor: couleurs.orange, backgroundColor: couleurs.orangeLueur },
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
  radioActif: { borderColor: couleurs.orange },
  radioPoint: { width: 10, height: 10, borderRadius: 5, backgroundColor: couleurs.orange },
  optionText: { flex: 1, fontSize: 14, lineHeight: 20, color: couleurs.texte },
  optionTextSelected: { fontWeight: '700', color: couleurs.texte },

  segmentRow: { flexDirection: 'row', gap: espace.sm },
  segmentBtn: {
    flex: 1,
    minHeight: CIBLE_TACTILE,
    borderWidth: 1,
    borderColor: couleurs.bordureForte,
    borderRadius: rayon.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.surface,
  },
  segmentText: { fontSize: 14, fontWeight: '700', color: couleurs.texteSecondaire },
  segmentTextActive: { color: couleurs.texteInverse },
  decisionRetourActive: { borderColor: couleurs.orange, backgroundColor: couleurs.orange, ...ombres.orange },
  decisionRebutActive: { borderColor: couleurs.dangerVif, backgroundColor: couleurs.dangerVif },
  decisionRemplacementActive: { borderColor: couleurs.teal, backgroundColor: couleurs.teal },

  noteBloc: {
    alignItems: 'center',
    gap: espace.sm,
    paddingVertical: espace.sm,
    borderRadius: rayon.md,
    backgroundColor: couleurs.fond,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: couleurs.bordure,
  },
  noteValeur: { ...typo.chiffre },
  noteSur: { fontSize: 15, fontWeight: '600', color: couleurs.texteDiscret },
  starsRow: { flexDirection: 'row', gap: espace.xs, justifyContent: 'center' },
  starBtn: {
    width: CIBLE_TACTILE,
    height: CIBLE_TACTILE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: CIBLE_TACTILE / 2,
  },
  starBtnPresse: { opacity: 0.7, transform: [{ scale: 0.92 }] },
  starText: { fontSize: 34, lineHeight: 40, color: couleurs.bordureForte },
  starTextActive: { color: couleurs.orange },

  gpsBloc: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.sm,
    alignSelf: 'flex-start',
    paddingHorizontal: espace.md,
    paddingVertical: espace.sm,
    borderRadius: rayon.pilule,
    backgroundColor: tons.succes.fond,
    borderWidth: 1,
    borderColor: tons.succes.bordure,
  },
  gpsPoint: { width: 8, height: 8, borderRadius: 4, backgroundColor: couleurs.succes },
  gpsText: { fontSize: 13.5, fontWeight: '700', color: couleurs.succes, fontVariant: ['tabular-nums'] },

  submitBtn: { marginTop: espace.sm },
});
