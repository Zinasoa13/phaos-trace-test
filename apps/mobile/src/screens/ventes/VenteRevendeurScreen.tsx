import SyncStatusBanner from '../../components/SyncStatusBanner';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CameraPreuveModal,
  type PhotoPreuveItem,
} from '../../components/CameraPreuveModal';
import { useGeolocation } from '../../hooks/useGeolocation';
import {
  ventesApi,
  type CreateVenteRevendeurResponse,
  type MoyenPaiementVente,
  type RevendeurExistantItem,
} from '../../services/ventes.api';
import { estResultatEnAttente } from '../../services/mouvement-sync.service';
import { compresserImages } from '../../utils/imageCompression';
import { ScanProduitInline } from '../../components/produit/ScanProduitInline';
import { FicheProduitMini } from '../../components/produit/FicheProduitMini';
import {
  ajouterNumeroSerie,
  avertissementVenteEnStock,
  separerNumerosSerie,
} from '../../components/produit/numerosSerie';
import { SkeletonListe } from '../../components/ui/Skeleton';
import { Bouton } from '../../components/ui/Bouton';
import {
  Bandeau,
  Carte,
  ChampTexte,
  EnTeteSection,
  EtatVide,
  Segment,
} from '../../components/ui/Elements';
import {
  CIBLE_TACTILE,
  couleurs,
  espace,
  ombres,
  rayon,
  tons,
  typo,
} from '../../theme';

const MOYENS_PAIEMENT: Array<{ value: MoyenPaiementVente; label: string }> = [
  { value: 'ESPECES', label: 'Espèces' },
  { value: 'ARGENT_MOBILE', label: 'Argent Mobile' },
  { value: 'VIREMENT', label: 'Virement' },
];

type ModeRevendeur = 'existant' | 'nouveau';

/** En-tête d'étape numérotée d'une carte du formulaire. */
function TitreEtape({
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
      <Text accessibilityRole="header" style={styles.etapeTitre} numberOfLines={1}>
        {titre}
        {obligatoire ? <Text style={styles.obligatoire}> *</Text> : null}
      </Text>
      {action}
    </View>
  );
}

/** Compare deux numéros sur leurs 9 derniers chiffres (034…, +26134…, espaces). */
function cleTelephone(valeur: string): string {
  return valeur.replace(/\D/g, '').slice(-9);
}

function normaliserRecherche(valeur: string): string {
  return valeur
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export const VenteRevendeurScreen: React.FC = () => {
  const {
    coordonnees,
    enChargement: gpsLoading,
    erreur: gpsError,
    rafraichirPosition,
  } = useGeolocation();

  const [revendeurs, setRevendeurs] = useState<RevendeurExistantItem[]>([]);
  const [chargementRevendeurs, setChargementRevendeurs] = useState(true);
  const [erreurRevendeurs, setErreurRevendeurs] = useState<string | null>(null);
  const [modeRevendeur, setModeRevendeur] = useState<ModeRevendeur>('existant');
  const [recherche, setRecherche] = useState('');
  const [revendeurSelectionne, setRevendeurSelectionne] =
    useState<RevendeurExistantItem | null>(null);

  const [nomAcheteur, setNomAcheteur] = useState('');
  const [telephone, setTelephone] = useState('');
  const [adresse, setAdresse] = useState('');
  const [region, setRegion] = useState('');
  const [numerosSerieText, setNumerosSerieText] = useState('');
  const [prixUnitaire, setPrixUnitaire] = useState('');
  const [moyenPaiement, setMoyenPaiement] =
    useState<MoyenPaiementVente>('ESPECES');
  const [photos, setPhotos] = useState<PhotoPreuveItem[]>([]);
  const [cameraVisible, setCameraVisible] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [messageEnAttente, setMessageEnAttente] = useState<string | null>(null);
  const [confirmation, setConfirmation] =
    useState<CreateVenteRevendeurResponse | null>(null);

  const chargerRevendeurs = useCallback(async () => {
    setChargementRevendeurs(true);
    setErreurRevendeurs(null);
    try {
      const liste = await ventesApi.listerRevendeursExistants();
      setRevendeurs(liste);
      return liste;
    } catch (err: unknown) {
      setErreurRevendeurs(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les revendeurs existants.',
      );
      return [];
    } finally {
      setChargementRevendeurs(false);
    }
  }, []);

  useEffect(() => {
    void chargerRevendeurs().then((liste) => {
      if (liste.length === 0) setModeRevendeur('nouveau');
    });
  }, [chargerRevendeurs]);

  const revendeursFiltres = useMemo(() => {
    const terme = normaliserRecherche(recherche);
    const termeTel = cleTelephone(recherche);
    const liste = terme
      ? revendeurs.filter(
          (r) =>
            normaliserRecherche(r.nom).includes(terme) ||
            normaliserRecherche(r.adresse_village_fokontany).includes(terme) ||
            normaliserRecherche(r.region).includes(terme) ||
            (termeTel.length >= 3 && cleTelephone(r.telephone).includes(termeTel)),
        )
      : revendeurs;
    return liste.slice(0, 50);
  }, [recherche, revendeurs]);

  // En saisie libre, signale un revendeur déjà enregistré avec ce numéro.
  const revendeurMemeTelephone = useMemo(() => {
    const cle = cleTelephone(telephone);
    if (modeRevendeur !== 'nouveau' || cle.length < 9) return null;
    return revendeurs.find((r) => cleTelephone(r.telephone) === cle) ?? null;
  }, [modeRevendeur, revendeurs, telephone]);

  const selectionnerRevendeur = (revendeur: RevendeurExistantItem) => {
    setModeRevendeur('existant');
    setRevendeurSelectionne(revendeur);
    setNomAcheteur(revendeur.nom);
    setTelephone(revendeur.telephone);
    setAdresse(revendeur.adresse_village_fokontany);
    setRegion(revendeur.region);
    setErreur(null);
  };

  const changerMode = (mode: ModeRevendeur) => {
    setModeRevendeur(mode);
    setRevendeurSelectionne(null);
    setRecherche('');
    setNomAcheteur('');
    setTelephone('');
    setAdresse('');
    setRegion('');
  };

  const handleSoumettre = async () => {
    setErreur(null);
    setMessageEnAttente(null);
    if (modeRevendeur === 'existant' && !revendeurSelectionne) {
      setErreur(
        'Sélectionnez un revendeur existant ou passez en « Nouveau revendeur ».',
      );
      return;
    }
    if (
      !nomAcheteur.trim() ||
      !telephone.trim() ||
      !adresse.trim() ||
      !region.trim()
    ) {
      setErreur(
        'Nom, téléphone, adresse et région du revendeur sont obligatoires.',
      );
      return;
    }
    if (photos.length === 0) {
      setErreur('Au moins une preuve photographique est obligatoire.');
      return;
    }
    if (!coordonnees) {
      setErreur('La position GPS est requise. Actualisez le signal GPS.');
      return;
    }
    const prix = Number(prixUnitaire.replace(',', '.'));
    if (!Number.isFinite(prix) || prix < 0) {
      setErreur('Veuillez saisir un prix unitaire valide.');
      return;
    }

    const numerosSerie = separerNumerosSerie(numerosSerieText);

    setSubmitting(true);
    try {
      const compressees = await compresserImages(photos);
      const res = await ventesApi.creerVenteRevendeur({
        revendeur_id: revendeurSelectionne?.id,
        nom_acheteur: nomAcheteur.trim(),
        telephone_acheteur: telephone.trim(),
        adresse_village_fokontany: adresse.trim(),
        region: region.trim(),
        numeros_serie: numerosSerie.length > 0 ? numerosSerie : undefined,
        prix_unitaire: prix,
        moyen_paiement: moyenPaiement,
        latitude: coordonnees.latitude,
        longitude: coordonnees.longitude,
        photos_urls: compressees.map((p) => p.uri),
      });

      if (estResultatEnAttente(res)) {
        setConfirmation(null);
        setMessageEnAttente(
          `Vente enregistrée sur le téléphone, en attente d'envoi. ${res.message}`,
        );
      } else {
        setMessageEnAttente(null);
        setConfirmation(res);
      }
      setRevendeurSelectionne(null);
      setRecherche('');
      setModeRevendeur('existant');
      void chargerRevendeurs();
      setNomAcheteur('');
      setTelephone('');
      setAdresse('');
      setRegion('');
      setNumerosSerieText('');
      setPrixUnitaire('');
      setPhotos([]);
    } catch (err: unknown) {
      setErreur(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la validation de la vente revendeur.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePartagerIdentifiants = async () => {
    if (!confirmation?.code_pin_genere) return;
    const message = `PHAOS TRACE — Identifiants Revendeur\nIdentifiant : ${confirmation.identifiant_telephone}\nCode PIN : ${confirmation.code_pin_genere}`;
    try {
      await Share.share({ message });
    } catch {
      Alert.alert('Identifiants Revendeur', message);
    }
  };

  return (
    <>
      <SyncStatusBanner />
    <ScrollView
      style={styles.ecran}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <EnTeteSection
        surtitre="Vente terrain"
        titre="Vente à revendeur"
        description="Sélectionnez un revendeur déjà enregistré ou créez-en un nouveau. Pour un nouveau revendeur, un compte avec code PIN est créé à la validation."
      />

      {erreur ? <Bandeau ton="danger" message={erreur} /> : null}
      {messageEnAttente ? <Bandeau ton="info" message={messageEnAttente} /> : null}

      {confirmation ? (
        <Carte accent={couleurs.succes} style={styles.pinCarte}>
          <View style={styles.pinEntete}>
            <View style={styles.pinIcone}>
              <Text style={styles.pinIconeTexte}>✓</Text>
            </View>
            <View style={styles.flex}>
              <Text accessibilityRole="header" style={styles.pinTitle}>
                Vente revendeur validée
              </Text>
              <Text style={styles.pinSubtitle} selectable>
                Identifiant : {confirmation.identifiant_telephone}
              </Text>
            </View>
          </View>
          {confirmation.code_pin_genere ? (
            <>
              <View style={styles.pinTuile}>
                <Text style={styles.pinCodeLabel}>Code PIN généré :</Text>
                <Text
                  style={styles.pinCode}
                  selectable
                  accessibilityLabel={`Code PIN généré : ${confirmation.code_pin_genere.split('').join(' ')}`}
                >
                  {confirmation.code_pin_genere}
                </Text>
              </View>
              <Bouton
                titre="Copier / Partager les identifiants"
                variante="sombre"
                icone="↗"
                pleineLargeur
                onPress={() => void handlePartagerIdentifiants()}
              />
            </>
          ) : (
            <Text style={styles.pinSubtitle}>
              Vente rattachée au compte revendeur existant.
            </Text>
          )}
        </Carte>
      ) : null}

      <Carte>
        <TitreEtape numero={1} titre="Revendeur" />
        <Segment<ModeRevendeur>
          options={[
            { valeur: 'existant', libelle: `Revendeur existant (${revendeurs.length})` },
            { valeur: 'nouveau', libelle: 'Nouveau revendeur' },
          ]}
          valeur={modeRevendeur}
          onChange={changerMode}
        />

        {modeRevendeur === 'existant' ? (
          <>
            <View style={styles.recherche}>
              <Text style={styles.rechercheIcone}>⌕</Text>
              <TextInput
                style={styles.rechercheSaisie}
                value={recherche}
                onChangeText={setRecherche}
                placeholder="Rechercher : nom, téléphone, village, région"
                placeholderTextColor={couleurs.texteDesactive}
                accessibilityLabel="Rechercher un revendeur"
                returnKeyType="search"
              />
            </View>
            {chargementRevendeurs ? (
              <SkeletonListe lignes={4} sousLignes={1} avatar libelle="Chargement des revendeurs" />
            ) : erreurRevendeurs ? (
              <View style={styles.blocErreur}>
                <Bandeau ton="danger" message={erreurRevendeurs} />
                <Bouton
                  titre="Réessayer"
                  variante="secondaire"
                  taille="compact"
                  icone="↻"
                  onPress={() => void chargerRevendeurs()}
                  style={styles.alignDebut}
                />
              </View>
            ) : revendeursFiltres.length === 0 ? (
              <EtatVide
                icone="⌕"
                titre={
                  revendeurs.length === 0
                    ? 'Aucun revendeur enregistré pour le moment.'
                    : 'Aucun revendeur ne correspond à la recherche.'
                }
              />
            ) : (
              <View style={styles.liste}>
                {revendeursFiltres.map((r) => {
                  const coche = revendeurSelectionne?.id === r.id;
                  return (
                    <Pressable
                      key={r.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: coche }}
                      accessibilityLabel={`${r.nom}, ${r.telephone || 'Téléphone non renseigné'}`}
                      style={({ pressed }) => [
                        styles.revendeurItem,
                        coche && styles.revendeurItemActif,
                        pressed && styles.presse,
                      ]}
                      onPress={() =>
                        coche
                          ? setRevendeurSelectionne(null)
                          : selectionnerRevendeur(r)
                      }
                    >
                      <View style={[styles.checkbox, coche && styles.checkboxActif]}>
                        {coche ? <Text style={styles.checkboxCoche}>✓</Text> : null}
                      </View>
                      <View style={styles.revendeurTextes}>
                        <Text style={styles.selectionNom} numberOfLines={1}>
                          {r.nom}
                        </Text>
                        <Text style={styles.revendeurInfo} numberOfLines={1}>
                          {r.telephone || 'Téléphone non renseigné'}
                          {r.region ? ` · ${r.region}` : ''}
                        </Text>
                        <Text style={styles.revendeurInfo} numberOfLines={1}>
                          {r.adresse_village_fokontany || 'Adresse non renseignée'} ·{' '}
                          {r.nombre_ventes} vente(s)
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {revendeurSelectionne ? (
              <View style={styles.selectionBox}>
                <Text style={styles.selectionSurtitre}>Revendeur sélectionné :</Text>
                <Text style={styles.selectionNomFort} numberOfLines={2}>
                  {revendeurSelectionne.nom}
                </Text>
                <ChampTexte
                  libelle="Adresse / Village / Fokontany"
                  obligatoire
                  value={adresse}
                  onChangeText={setAdresse}
                  placeholder="Fokontany / Village"
                />
                <ChampTexte
                  libelle="Région"
                  obligatoire
                  value={region}
                  onChangeText={setRegion}
                  placeholder="ex: Analamanga"
                />
              </View>
            ) : null}
          </>
        ) : (
          <>
            <ChampTexte
              libelle="Nom du revendeur"
              obligatoire
              value={nomAcheteur}
              onChangeText={setNomAcheteur}
              placeholder="ex: Rakoto Jean"
            />

            <ChampTexte
              libelle="Numéro de téléphone"
              obligatoire
              keyboardType="phone-pad"
              value={telephone}
              onChangeText={setTelephone}
              placeholder="0341234567"
            />
            {revendeurMemeTelephone ? (
              <View style={styles.blocErreur}>
                <Bandeau
                  ton="alerte"
                  message={`Ce numéro appartient déjà au revendeur « ${revendeurMemeTelephone.nom} » (${revendeurMemeTelephone.nombre_ventes} vente(s)). La vente lui sera rattachée, aucun nouveau compte ne sera créé.`}
                />
                <Bouton
                  titre="Sélectionner ce revendeur"
                  variante="secondaire"
                  taille="compact"
                  onPress={() => selectionnerRevendeur(revendeurMemeTelephone)}
                  style={styles.alignDebut}
                />
              </View>
            ) : null}

            <ChampTexte
              libelle="Adresse / Village / Fokontany"
              obligatoire
              value={adresse}
              onChangeText={setAdresse}
              placeholder="Fokontany / Village"
            />
            <ChampTexte
              libelle="Région"
              obligatoire
              value={region}
              onChangeText={setRegion}
              placeholder="ex: Analamanga"
            />
          </>
        )}
      </Carte>

      <Carte>
        <TitreEtape numero={2} titre="Produits & Paiement" />
        <ScanProduitInline
          libelle="Scanner le QR code d’un foyer"
          onNumeroSerie={(numero) =>
            setNumerosSerieText((texte) => ajouterNumeroSerie(texte, numero))
          }
        />
        <ChampTexte
          libelle="Numéros de série des foyers"
          aide="Séparés par virgule ou retour à la ligne."
          multiline
          value={numerosSerieText}
          onChangeText={setNumerosSerieText}
          placeholder="ex: PT-002-000077, PT-002-000078"
          autoCapitalize="characters"
        />
        {separerNumerosSerie(numerosSerieText).map((numero) => (
          <FicheProduitMini
            key={numero}
            numeroSerie={numero}
            avertissement={avertissementVenteEnStock}
          />
        ))}

        <View style={styles.separateur} />

        <ChampTexte
          libelle="Prix unitaire (Ar)"
          obligatoire
          keyboardType="numeric"
          value={prixUnitaire}
          onChangeText={setPrixUnitaire}
          placeholder="ex: 45000"
        />

        <View style={styles.champ}>
          <Text style={typo.etiquette}>Moyen de paiement</Text>
          <Segment<MoyenPaiementVente>
            options={MOYENS_PAIEMENT.map((m) => ({ valeur: m.value, libelle: m.label }))}
            valeur={moyenPaiement}
            onChange={setMoyenPaiement}
          />
        </View>
      </Carte>

      <Carte>
        <TitreEtape
          numero={3}
          titre={`Preuves photo (${photos.length})`}
          obligatoire
          action={
            <Bouton
              titre="Prendre une photo"
              variante="secondaire"
              taille="compact"
              icone="◉"
              onPress={() => setCameraVisible(true)}
            />
          }
        />
        {photos.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.galerie}
          >
            {photos.map((p) => (
              <Image
                key={p.id}
                source={{ uri: p.uri }}
                style={styles.thumbnail}
                accessibilityIgnoresInvertColors
              />
            ))}
          </ScrollView>
        ) : (
          <View style={styles.zoneVide}>
            <Text style={styles.muted}>Aucune photo capturée.</Text>
          </View>
        )}
      </Carte>

      <Carte>
        <TitreEtape
          numero={4}
          titre="Position GPS"
          action={
            <Bouton
              titre="Actualiser"
              variante="fantome"
              taille="compact"
              icone="↻"
              onPress={() => void rafraichirPosition()}
            />
          }
        />
        {gpsLoading ? (
          <View style={styles.gpsBloc}>
            <ActivityIndicator color={couleurs.orange} />
          </View>
        ) : coordonnees ? (
          <View style={[styles.gpsBloc, styles.gpsOk]}>
            <View style={[styles.gpsPoint, styles.gpsPointOk]} />
            <Text style={styles.gpsText} selectable>
              {coordonnees.latitude.toFixed(6)}, {coordonnees.longitude.toFixed(6)}
            </Text>
          </View>
        ) : (
          <View style={[styles.gpsBloc, styles.gpsKo]} accessibilityRole="alert">
            <View style={[styles.gpsPoint, styles.gpsPointKo]} />
            <Text style={styles.errorText}>
              {gpsError || 'Position GPS indisponible'}
            </Text>
          </View>
        )}
      </Carte>

      <Bouton
        titre="Valider la vente à revendeur"
        chargement={submitting}
        pleineLargeur
        onPress={() => void handleSoumettre()}
      />

      <CameraPreuveModal
        visible={cameraVisible}
        photos={photos}
        onChangePhotos={setPhotos}
        onClose={() => setCameraVisible(false)}
      />
    </ScrollView>
    </>
  );
};

export default VenteRevendeurScreen;

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: couleurs.fond },
  container: {
    padding: espace.lg,
    paddingTop: espace.xl,
    gap: espace.lg,
    paddingBottom: espace.xxxl + espace.lg,
  },
  flex: { flex: 1 },
  alignDebut: { alignSelf: 'flex-start' },
  presse: { opacity: 0.88, transform: [{ scale: 0.985 }] },

  // En-tête d'étape
  etape: { flexDirection: 'row', alignItems: 'center', gap: espace.sm + 2 },
  etapeNumero: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: couleurs.orangeLueur,
    borderWidth: 1,
    borderColor: couleurs.orangePale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  etapeNumeroTexte: { fontSize: 13, fontWeight: '800', color: couleurs.orange },
  etapeTitre: { ...typo.sousTitre, flex: 1 },
  obligatoire: { color: couleurs.orange },

  champ: { gap: 6 },
  separateur: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: couleurs.bordure,
    marginVertical: espace.xs,
  },

  // Recherche
  recherche: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.sm,
    minHeight: CIBLE_TACTILE,
    borderRadius: rayon.md,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    backgroundColor: couleurs.surfaceDouce,
    paddingHorizontal: espace.md,
  },
  rechercheIcone: { fontSize: 18, color: couleurs.texteDiscret },
  rechercheSaisie: {
    flex: 1,
    minHeight: CIBLE_TACTILE,
    fontSize: 15,
    color: couleurs.texte,
  },

  // Liste des revendeurs
  liste: { gap: espace.sm },
  blocErreur: { gap: espace.sm },
  revendeurItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    minHeight: 64,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: rayon.md,
    paddingHorizontal: espace.md,
    paddingVertical: espace.sm + 2,
    backgroundColor: couleurs.surface,
  },
  revendeurItemActif: {
    borderColor: couleurs.orange,
    backgroundColor: couleurs.orangeLueur,
    ...ombres.douce,
  },
  revendeurTextes: { flex: 1, gap: 2 },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: couleurs.bordureForte,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.surface,
  },
  checkboxActif: { borderColor: couleurs.orange, backgroundColor: couleurs.orange },
  checkboxCoche: { color: couleurs.texteInverse, fontSize: 14, fontWeight: '800', lineHeight: 16 },
  selectionNom: { ...typo.corpsFort },
  revendeurInfo: { fontSize: 12.5, lineHeight: 17, color: couleurs.texteDiscret },

  // Revendeur sélectionné
  selectionBox: {
    backgroundColor: couleurs.orangeLueur,
    borderColor: couleurs.orangePale,
    borderWidth: 1,
    borderRadius: rayon.lg,
    padding: espace.lg,
    gap: espace.md,
  },
  selectionSurtitre: { ...typo.surtitre },
  selectionNomFort: { ...typo.sousTitre, marginTop: -espace.sm },

  // Photos
  galerie: { gap: espace.sm },
  thumbnail: {
    width: 84,
    height: 84,
    borderRadius: rayon.md,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    backgroundColor: couleurs.surfaceDouce,
  },
  zoneVide: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: couleurs.bordureForte,
    borderRadius: rayon.md,
    backgroundColor: couleurs.fond,
    paddingVertical: espace.xl,
    alignItems: 'center',
  },
  muted: { ...typo.legende },

  // GPS
  gpsBloc: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.sm + 2,
    minHeight: CIBLE_TACTILE,
    borderRadius: rayon.md,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    backgroundColor: couleurs.surfaceDouce,
    paddingHorizontal: espace.md,
    paddingVertical: espace.sm + 2,
    justifyContent: 'center',
  },
  gpsOk: { justifyContent: 'flex-start', backgroundColor: tons.succes.fond, borderColor: tons.succes.bordure },
  gpsKo: { justifyContent: 'flex-start', backgroundColor: tons.danger.fond, borderColor: tons.danger.bordure },
  gpsPoint: { width: 8, height: 8, borderRadius: 4 },
  gpsPointOk: { backgroundColor: couleurs.succes },
  gpsPointKo: { backgroundColor: couleurs.dangerVif },
  gpsText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.3, color: couleurs.succes },
  errorText: { flex: 1, fontSize: 13, lineHeight: 18, color: couleurs.danger },

  // Confirmation / code PIN
  pinCarte: { backgroundColor: couleurs.surface },
  pinEntete: { flexDirection: 'row', alignItems: 'center', gap: espace.md },
  pinIcone: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: tons.succes.fond,
    borderWidth: 1,
    borderColor: tons.succes.bordure,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinIconeTexte: { fontSize: 18, fontWeight: '800', color: couleurs.succes },
  pinTitle: { ...typo.sousTitre, color: couleurs.succes },
  pinSubtitle: { fontSize: 13, lineHeight: 19, color: couleurs.texteSecondaire },
  pinTuile: {
    backgroundColor: couleurs.encre,
    borderRadius: rayon.lg,
    paddingVertical: espace.lg,
    paddingHorizontal: espace.lg,
    alignItems: 'center',
    gap: espace.xs,
    ...ombres.carte,
  },
  pinCodeLabel: { ...typo.surtitre, color: couleurs.orangeClair },
  pinCode: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: 8,
    color: couleurs.texteInverse,
  },
});
