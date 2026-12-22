import { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraPreuveModal, type PhotoPreuveItem } from '../components/CameraPreuveModal';
import SyncStatusBanner from '../components/SyncStatusBanner';
import { ScanProduitInline } from '../components/produit/ScanProduitInline';
import { FicheProduitMini } from '../components/produit/FicheProduitMini';
import { distributionsApi, type CanalDistribution, type CreationDistribution, type MenageMobileOption, type ProjetMobileOption, type ProduitDistributionMobileOption } from '../services/distributions.api';
import { compresserImages } from '../utils/imageCompression';
import { API_BASE_URL as API_BASE } from '../services/api-base';
import { SkeletonListe } from '../components/ui/Skeleton';
import { Bouton } from '../components/ui/Bouton';
import {
  Bandeau,
  Carte,
  ChampTexte,
  EnTeteSection,
  LigneInfo,
  Pastille,
} from '../components/ui/Elements';
import { CIBLE_TACTILE, couleurs, espace, ombres, rayon, typo } from '../theme';

interface DistributionScreenProps {
  route?: { params?: { productId?: string; numeroSerie?: string; modele?: string } };
  navigation?: {
    navigate: (route: 'ScannerQr', params?: { mode?: 'distribution' }) => void;
    goBack?: () => void;
  };
}

const TRANCHE_MENAGES = 20;

function messageErreurChargement(erreur: unknown, ressource: string): string {
  const detail = erreur instanceof Error ? erreur.message : '';
  if (/NoRouteToHost|Network request failed|Failed to fetch|fetch failed|Host unreachable/i.test(detail)) {
    return `Serveur inaccessible (${detail}). Vérifiez que le téléphone et le backend sont sur le même réseau Wi-Fi, que l’adresse ${API_BASE} est correcte, et que le port 3000 est autorisé.`;
  }
  return detail || `Impossible de charger ${ressource}.`;
}

export default function DistributionScreen({ route, navigation }: DistributionScreenProps = {}) {
  const routeParams = useLocalSearchParams<{
    productId?: string;
    numeroSerie?: string;
    modele?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [coordonnees, setCoordonnees] = useState<{ latitude: number; longitude: number; precisionGps?: number | null } | null>(null);
  const [gpsEnCours, setGpsEnCours] = useState(true);
  const [erreurGps, setErreurGps] = useState('');
  const [canal, setCanal] = useState<CanalDistribution>('gratuit');
  const [projets, setProjets] = useState<ProjetMobileOption[]>([]);
  const [projetIdSelectionne, setProjetIdSelectionne] = useState<string>('');
  const [projetsEnCours, setProjetsEnCours] = useState(true);
  const [erreurProjets, setErreurProjets] = useState('');
  const [produitsDisponibles, setProduitsDisponibles] = useState<ProduitDistributionMobileOption[]>([]);
  const [produitsSelectionnes, setProduitsSelectionnes] = useState<ProduitDistributionMobileOption[]>([]);
  const [produitsEnCours, setProduitsEnCours] = useState(true);
  const [erreurProduits, setErreurProduits] = useState('');
  const [rechercheProduit, setRechercheProduit] = useState('');
  const [donneesARecharger, setDonneesARecharger] = useState(0);
  const [menages, setMenages] = useState<MenageMobileOption[]>([]);
  const [menageIdSelectionne, setMenageIdSelectionne] = useState<string>('');
  const [menagesEnCours, setMenagesEnCours] = useState(false);
  const [erreurMenages, setErreurMenages] = useState('');
  const [rechercheMenage, setRechercheMenage] = useState('');
  // Affichage par tranches : la liste peut compter des milliers de ménages.
  const [menagesAffiches, setMenagesAffiches] = useState(TRANCHE_MENAGES);
  const [listeMenagesOuverte, setListeMenagesOuverte] = useState(false);
  const [prix, setPrix] = useState('');
  const [paiementAcquitte, setPaiementAcquitte] = useState(false);
  const [photos, setPhotos] = useState<PhotoPreuveItem[]>([]);
  const [facturePaiement, setFacturePaiement] = useState<CreationDistribution['facture_paiement']>(null);
  const [cameraVisible, setCameraVisible] = useState(false);
  const [soumissionEnCours, setSoumissionEnCours] = useState(false);
  const [erreur, setErreur] = useState('');
  const [dernierNumeroScanne, setDernierNumeroScanne] = useState('');

  useEffect(() => {
    let actif = true;
    async function acquerirPosition() {
      setGpsEnCours(true);
      setErreurGps('');
      try {
        let { status } = await Location.getForegroundPermissionsAsync();
        if (status !== Location.PermissionStatus.GRANTED) {
          ({ status } = await Location.requestForegroundPermissionsAsync());
        }
        if (status !== Location.PermissionStatus.GRANTED) {
          throw new Error('Autorisez la localisation pour enregistrer le point de remise.');
        }
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        if (actif) {
          setCoordonnees({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            precisionGps: position.coords.accuracy,
          });
        }
      } catch (e) {
        if (actif) setErreurGps((e as Error).message || 'Impossible de récupérer la position GPS.');
      } finally {
        if (actif) setGpsEnCours(false);
      }
    }
    void acquerirPosition();
    return () => { actif = false; };
  }, []);

  useEffect(() => {
    let actif = true;
    setProjetsEnCours(true);
    setErreurProjets('');
    void distributionsApi.listerProjets().then((liste) => {
      if (!actif) return;
      setProjets(liste);
      if (liste.length > 0) {
        setProjetIdSelectionne((prev) => prev || liste[0].id);
      }
    }).catch((e: unknown) => {
      if (actif) {
        setProjets([]);
        setErreurProjets(messageErreurChargement(e, 'projets'));
      }
    }).finally(() => {
      if (actif) setProjetsEnCours(false);
    });
    return () => { actif = false; };
  }, [donneesARecharger]);

  useEffect(() => {
    let actif = true;
    setProduitsEnCours(true);
    setErreurProduits('');
    void distributionsApi.listerProduitsDisponibles().then((liste) => {
      if (!actif) return;
      setProduitsDisponibles(liste);
      setProduitsSelectionnes((selection) =>
        selection.filter((item) => liste.some((disponible) => disponible.id === item.id)),
      );
    }).catch((e: unknown) => {
      if (actif) {
        setProduitsDisponibles([]);
        setErreurProduits(messageErreurChargement(e, 'foyers'));
      }
    }).finally(() => {
      if (actif) setProduitsEnCours(false);
    });
    return () => { actif = false; };
  }, [donneesARecharger]);

  useEffect(() => {
    let actif = true;
    setMenagesEnCours(true);
    setErreurMenages('');
    void distributionsApi
      .listerMenages()
      .then((liste) => {
        if (!actif) return;
        setMenages(liste);
      })
      .catch((e: unknown) => {
        if (actif) {
          setMenages([]);
          setErreurMenages(messageErreurChargement(e, 'les ménages'));
        }
      })
      .finally(() => {
        if (actif) setMenagesEnCours(false);
      });
    return () => { actif = false; };
  }, [donneesARecharger]);

  const projetSelectionne = projets.find((p) => p.id === projetIdSelectionne) || null;
  const menageSelectionne = menages.find((m) => m.id === menageIdSelectionne) || null;
  const menagesFiltres = menages.filter((menage) => {
    const filtre = rechercheMenage.trim().toLocaleLowerCase();
    if (!filtre) return true;
    return [
      menage.nom_complet,
      menage.nom_chef_menage,
      menage.cin,
      menage.telephone,
      menage.numero_serie,
      menage.localite,
      menage.commune,
      menage.district,
      menage.region,
    ].some((valeur) => valeur?.toLocaleLowerCase().includes(filtre));
  });
  const produitsFiltres = produitsDisponibles.filter((item) =>
    `${item.numero_serie} ${item.modele}`.toLocaleLowerCase().includes(
      rechercheProduit.trim().toLocaleLowerCase(),
    ),
  );
  const bailleurAssocie =
    projetSelectionne?.bailleur?.name ||
    projetSelectionne?.nom_bailleur ||
    projetSelectionne?.ministere?.name ||
    projetSelectionne?.nom_ministere ||
    'Programme terrain';

  const produitScanne = route?.params?.productId || routeParams.productId;
  useEffect(() => {
    if (!produitScanne || produitsEnCours) return;
    if (erreurProduits) {
      setErreur(`Impossible de vérifier le foyer scanné : ${erreurProduits}`);
      return;
    }
    const produitLu = produitsDisponibles.find(
      (produit) => produit.id === produitScanne,
    );
    if (!produitLu) {
      setErreur('Le foyer scanné n’est plus disponible pour une distribution.');
      return;
    }
    setProduitsSelectionnes((selection) =>
      selection.some((item) => item.id === produitLu.id)
        ? selection
        : [...selection, produitLu],
    );
    setErreur('');
  }, [produitScanne, produitsDisponibles, produitsEnCours, erreurProduits]);

  /** Scan intégré : le foyer reconnu est ajouté à la sélection sans changer de page. */
  function selectionnerParNumeroSerie(numero: string) {
    setErreur('');
    setDernierNumeroScanne(numero);
    const cle = numero.trim().toLocaleLowerCase();
    const produitLu = produitsDisponibles.find(
      (produit) => produit.numero_serie.toLocaleLowerCase() === cle,
    );
    if (!produitLu) return;
    setProduitsSelectionnes((selection) =>
      selection.some((item) => item.id === produitLu.id)
        ? selection
        : [...selection, produitLu],
    );
  }

  function avertissementDistribution(produit: { id: string }): string | null {
    if (produitsEnCours) return null;
    return produitsDisponibles.some((item) => item.id === produit.id)
      ? null
      : 'Ce foyer n’est pas disponible pour une distribution (déjà distribué, vendu ou QR non actif).';
  }

  function basculerSelectionProduit(produit: ProduitDistributionMobileOption) {
    setProduitsSelectionnes((selection) =>
      selection.some((item) => item.id === produit.id)
        ? selection.filter((item) => item.id !== produit.id)
        : [...selection, produit],
    );
    setErreur('');
  }

  function selectionnerMenage(menage: MenageMobileOption) {
    const projetDuMenage = menage.projet_id
      ? projets.find((projet) => projet.id === menage.projet_id)
      : null;
    if (menage.projet_id && !projetDuMenage) {
      setErreur('Le projet associé à ce ménage n’est pas disponible pour votre compte.');
      return;
    }
    if (projetDuMenage) setProjetIdSelectionne(projetDuMenage.id);
    setMenageIdSelectionne(menage.id);
    setRechercheMenage('');
    setListeMenagesOuverte(false);
    setErreur('');
  }

  async function choisirPhoto() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setErreur('Autorisez l’accès aux photos pour joindre une preuve.');
      return;
    }
    const resultat = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.8,
    });
    if (resultat.canceled) return;
    const nouvellesPhotos = resultat.assets.map((asset) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      uri: asset.uri,
      type_mime: asset.mimeType || 'image/jpeg',
      date_capture: new Date().toISOString(),
      width: asset.width,
      height: asset.height,
    }));
    setPhotos((actuelles) => [...actuelles, ...nouvellesPhotos]);
  }

  async function choisirFacturePaiement() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setErreur('Autorisez l’accès aux photos pour joindre la facture de paiement.');
      return;
    }
    const resultat = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (resultat.canceled || !resultat.assets[0]) return;
    const asset = resultat.assets[0];
    try {
      const compressee = (await compresserImages([{
        id: `facture-${Date.now()}`,
        uri: asset.uri,
        type_mime: asset.mimeType || 'image/jpeg',
        date_capture: new Date().toISOString(),
        width: asset.width,
        height: asset.height,
      }]))[0];
      setFacturePaiement({
        uri: compressee.uri,
        name: `facture_paiement_${Date.now()}.jpg`,
        type: 'image/jpeg',
      });
      setErreur('');
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Impossible de préparer la facture.');
    }
  }

  function validerFormulaire(): string | null {
    if (produitsSelectionnes.length === 0) return 'Sélectionnez au moins un foyer dans la liste ou scannez son QR code.';
    if (!projetIdSelectionne) return 'Sélectionnez le projet auquel rattacher la distribution.';
    if (!menageIdSelectionne) return 'Sélectionnez le ménage bénéficiaire dans la liste des ménages importés.';
    if (canal === 'subventionne') {
      const montant = Number(prix.replace(',', '.'));
      if (!prix.trim() || !Number.isFinite(montant) || montant <= 0) return 'Saisissez un prix convenu valide.';
      if (!paiementAcquitte) return 'Confirmez l’encaissement avant de soumettre la distribution.';
    }
    if (gpsEnCours || !coordonnees) return 'La position GPS est nécessaire pour enregistrer la distribution.';
    return null;
  }

  async function soumettre() {
    const erreurValidation = validerFormulaire();
    if (erreurValidation) {
      setErreur(erreurValidation);
      return;
    }
    if (produitsSelectionnes.length === 0 || !coordonnees) return;

    setSoumissionEnCours(true);
    setErreur('');
    const donneesCommunes: Omit<CreationDistribution, 'produit_id'> = {
      projet_id: projetIdSelectionne,
      menage_id: menageIdSelectionne,
      canal,
      ...(canal === 'subventionne' ? { prix: Number(prix.replace(',', '.')) } : {}),
      statut_paiement: canal === 'subventionne' ? 'paye' : 'non_applicable',
      latitude: coordonnees.latitude,
      longitude: coordonnees.longitude,
      ...(coordonnees.precisionGps !== null && coordonnees.precisionGps !== undefined
        ? { precision_gps: coordonnees.precisionGps }
        : {}),
      date_capture_appareil: new Date().toISOString(),
      photos,
      ...(canal === 'subventionne' && facturePaiement
        ? { facture_paiement: facturePaiement }
        : {}),
    };

    let nombreEnregistrees = 0;
    const produitsRestants = [...produitsSelectionnes];
    try {
      let nombreEnAttenteSync = 0;
      const messagesEnAttente: string[] = [];
      for (const produit of produitsSelectionnes) {
        const resultat = await distributionsApi.creer({
          ...donneesCommunes,
          produit_id: produit.id,
        });
        nombreEnregistrees += 1;
        setMenages((disponibles) =>
          disponibles.filter((menage) => menage.id !== donneesCommunes.menage_id),
        );
        setProduitsDisponibles((disponibles) =>
          disponibles.filter((item) => item.id !== produit.id),
        );
        if (resultat.enAttenteSync) {
          nombreEnAttenteSync += 1;
          if (typeof resultat.message === 'string') {
            messagesEnAttente.push(resultat.message);
          }
        }
        produitsRestants.shift();
        setProduitsSelectionnes([...produitsRestants]);
      }
      if (nombreEnAttenteSync > 0) {
        const detail = messagesEnAttente[0]
          ? `\n\nDétail : ${messagesEnAttente[0]}`
          : '';
        Alert.alert(
          'Distribution enregistrée hors ligne',
          `${nombreEnAttenteSync} distribution(s) sur ${nombreEnregistrees} conservée(s) sur cet appareil. Elles seront envoyées automatiquement au retour du réseau.${detail}`,
        );
      } else {
        Alert.alert(
          'Distribution enregistrée',
          `${nombreEnregistrees} foyer(s) ont été attribués à ${menageSelectionne?.nom_complet || 'ce ménage'}.`,
        );
      }
      setMenageIdSelectionne('');
      setPrix('');
      setPaiementAcquitte(false);
      setPhotos([]);
      setFacturePaiement(null);
      if (navigation?.goBack) navigation.goBack();
      else if (router.canGoBack?.()) router.back();
    } catch (e) {
      const detail = e instanceof Error ? e.message : 'Impossible d’enregistrer la distribution.';
      setErreur(
        nombreEnregistrees > 0
          ? `${nombreEnregistrees} foyer(s) ont été enregistrés; les suivants ont échoué. ${detail} Les foyers restants sont encore sélectionnés.`
          : detail,
      );
    } finally {
      setSoumissionEnCours(false);
    }
  }

  const recharger = () => setDonneesARecharger((valeur) => valeur + 1);
  const localisationMenage = menageSelectionne
    ? [menageSelectionne.localite, menageSelectionne.commune, menageSelectionne.district, menageSelectionne.region]
      .filter(Boolean)
      .join(' · ') || 'Non renseignée'
    : '';
  const tailleMenage = menageSelectionne
    ? `${menageSelectionne.nombre_personnes ?? 'Non renseignée'}${
      menageSelectionne.nombre_adultes !== null ? ` · Adultes : ${menageSelectionne.nombre_adultes}` : ''
    }${menageSelectionne.nombre_enfants !== null ? ` · Enfants : ${menageSelectionne.nombre_enfants}` : ''}`
    : '';
  const statutGps: { libelle: string; ton: 'neutre' | 'succes' | 'danger' } = gpsEnCours
    ? { libelle: 'Acquisition…', ton: 'neutre' }
    : coordonnees
      ? { libelle: 'Position acquise', ton: 'succes' }
      : { libelle: 'Indisponible', ton: 'danger' };

  return (
    <>
      <SyncStatusBanner />
      <ScrollView
        style={styles.ecran}
        contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + espace.xxxl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.enTete}>
          <Text style={typo.surtitre}>Distribution terrain</Text>
          <Text accessibilityRole="header" style={styles.title}>Nouvelle distribution</Text>
          <Text style={styles.intro}>Sélectionnez le projet, le ménage bénéficiaire importé et l’équipement à remettre.</Text>
        </View>

        {/* Étape 1 — Canal */}
        <Carte style={styles.section}>
          <EnTeteSection surtitre="Étape 1" titre="Canal de distribution" />
          <View accessibilityRole="tablist" style={styles.segment}>
            {([
              ['gratuit', 'Distribution Gratuite'],
              ['subventionne', 'Distribution Subventionnée'],
            ] as const).map(([valeur, libelle]) => {
              const actif = canal === valeur;
              return (
                <Pressable
                  key={valeur}
                  accessibilityRole="tab"
                  accessibilityLabel={libelle}
                  accessibilityState={{ selected: actif }}
                  onPress={() => {
                    setCanal(valeur);
                    if (valeur === 'gratuit') setFacturePaiement(null);
                    setErreur('');
                  }}
                  style={({ pressed }) => [
                    styles.segmentButton,
                    actif && styles.segmentActive,
                    pressed && styles.presse,
                  ]}
                >
                  <Text style={[styles.segmentText, actif && styles.segmentTextActive]}>{libelle}</Text>
                </Pressable>
              );
            })}
          </View>
          {canal === 'subventionne' && (
            <View style={styles.financeBox}>
              <ChampTexte
                libelle="Prix convenu par foyer (MGA)"
                obligatoire
                value={prix}
                onChangeText={setPrix}
                placeholder="Ex. 25000"
                keyboardType="decimal-pad"
              />
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>
                  Paiement acquitté <Text style={styles.obligatoire}>*</Text>
                </Text>
                <Switch
                  value={paiementAcquitte}
                  onValueChange={setPaiementAcquitte}
                  accessibilityLabel="Paiement acquitté"
                  trackColor={{ false: couleurs.bordureForte, true: couleurs.orangeClair }}
                  thumbColor={paiementAcquitte ? couleurs.orange : couleurs.surface}
                  ios_backgroundColor={couleurs.bordureForte}
                />
              </View>
              {!paiementAcquitte && <Text style={styles.helper}>Confirmez l’encaissement pour valider une distribution subventionnée.</Text>}
              <View style={styles.factureBloc}>
                <Text style={styles.label}>Facture de paiement (facultative)</Text>
                <Text style={styles.helper}>
                  Vous pouvez soumettre sans facture. Son absence créera une anomalie « Manque de preuves — Facture de paiement ».
                </Text>
                {facturePaiement ? (
                  <View style={styles.factureLigne}>
                    <Text style={styles.factureNom} numberOfLines={1}>{facturePaiement.name}</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Retirer la facture de paiement"
                      hitSlop={12}
                      onPress={() => setFacturePaiement(null)}
                      style={({ pressed }) => pressed && styles.presse}
                    >
                      <Text style={styles.removeText}>Retirer</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Bouton
                    titre="Ajouter la facture de paiement"
                    variante="secondaire"
                    taille="compact"
                    icone="＋"
                    onPress={() => void choisirFacturePaiement()}
                  />
                )}
              </View>
            </View>
          )}
        </Carte>

        {/* Étape 2 — Projet */}
        <Carte style={styles.section}>
          <EnTeteSection surtitre="Étape 2" titre="Projet & Bailleur / Ministère" />
          {projetsEnCours ? (
            <SkeletonListe lignes={3} sousLignes={1} libelle="Chargement des projets" />
          ) : !!erreurProjets ? (
            <>
              <Bandeau ton="danger" message={erreurProjets} />
              <Bouton titre="Réessayer le chargement" variante="secondaire" taille="compact" onPress={recharger} />
            </>
          ) : projets.length === 0 ? (
            <Bandeau ton="alerte" message="Aucun projet ouvert à la distribution : les projets existants ont atteint leur quota de foyers, ou aucun projet n’a encore été créé." />
          ) : (
            <>
              <View accessibilityRole="radiogroup" style={styles.liste}>
                {projets.map((p) => {
                  const actif = p.id === projetIdSelectionne;
                  return (
                    <Pressable
                      key={p.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: actif }}
                      onPress={() => {
                        setProjetIdSelectionne(p.id);
                        setMenageIdSelectionne('');
                        setRechercheMenage('');
                        setListeMenagesOuverte(false);
                      }}
                      style={({ pressed }) => [
                        styles.optionLigne,
                        actif && styles.optionActive,
                        pressed && styles.presse,
                      ]}
                    >
                      <View style={[styles.radio, actif && styles.radioActif]}>
                        {actif && <View style={styles.radioPoint} />}
                      </View>
                      <Text style={[styles.optionTexte, actif && styles.optionTexteActif]} numberOfLines={2}>
                        {p.titre} <Text style={styles.optionId}>({p.id.slice(0, 8)}…)</Text>
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {projetSelectionne && (
                <View style={styles.bailleurLigne}>
                  <Text style={styles.helper}>Bailleur / Ministère rattaché :</Text>
                  <Pastille libelle={bailleurAssocie} ton="info" />
                </View>
              )}
            </>
          )}
        </Carte>

        {/* Étape 3 — Foyers */}
        <Carte style={styles.section}>
          <EnTeteSection
            surtitre="Étape 3"
            titre="Foyers à distribuer"
            description="Scannez un QR (la caméra s’ouvre ici) pour reconnaître et ajouter automatiquement le foyer à la sélection, ou choisissez-le dans la liste. Le stock et les statuts changent à l’enregistrement du formulaire."
            action={produitsSelectionnes.length > 0 ? (
              <Pastille libelle={`${produitsSelectionnes.length}`} ton="marque" />
            ) : undefined}
          />
          <ScanProduitInline
            libelle="Scanner et sélectionner un foyer (optionnel)"
            onNumeroSerie={selectionnerParNumeroSerie}
          />
          {!!dernierNumeroScanne && (
            <FicheProduitMini
              numeroSerie={dernierNumeroScanne}
              avertissement={avertissementDistribution}
            />
          )}
          {produitsSelectionnes.length > 0 && (
            <View style={styles.selectionCard}>
              <Text style={styles.selectionTitre}>Sélectionnés : {produitsSelectionnes.length}</Text>
              {produitsSelectionnes.map((item) => (
                <View key={item.id} style={styles.selectedProductRow}>
                  <View style={styles.flex}>
                    <Text style={styles.productSerial} numberOfLines={1}>{item.numero_serie}</Text>
                    {!!item.modele && <Text style={styles.helper} numberOfLines={1}>{item.modele}</Text>}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Retirer le foyer ${item.numero_serie}`}
                    hitSlop={12}
                    onPress={() => basculerSelectionProduit(item)}
                    style={({ pressed }) => [styles.retirerPilule, pressed && styles.presse]}
                  >
                    <Text style={styles.removeText}>Retirer</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
          {produitsEnCours ? (
            <SkeletonListe lignes={4} sousLignes={1} libelle="Chargement des foyers disponibles" />
          ) : !!erreurProduits ? (
            <>
              <Bandeau ton="danger" message={erreurProduits} />
              <Bouton titre="Réessayer le chargement" variante="secondaire" taille="compact" onPress={recharger} />
            </>
          ) : produitsDisponibles.length === 0 ? (
            <Bandeau ton="alerte" message="Aucun foyer disponible en stock avec un QR actif." />
          ) : (
            <>
              <TextInput
                value={rechercheProduit}
                onChangeText={setRechercheProduit}
                placeholder={`Rechercher parmi ${produitsDisponibles.length} foyers par numéro ou modèle`}
                placeholderTextColor={couleurs.texteDesactive}
                accessibilityLabel="Rechercher un foyer"
                autoCapitalize="characters"
                style={styles.input}
              />
              <ScrollView
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                style={styles.listeDefilante}
                contentContainerStyle={styles.liste}
              >
                {produitsFiltres.length === 0 ? (
                  <Text style={styles.helperCentre}>Aucun foyer ne correspond à cette recherche.</Text>
                ) : (
                  produitsFiltres.map((item) => {
                    const actif = produitsSelectionnes.some((selection) => selection.id === item.id);
                    return (
                      <Pressable
                        key={item.id}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: actif }}
                        accessibilityLabel={`Foyer ${item.numero_serie}${item.modele ? `, ${item.modele}` : ''}`}
                        onPress={() => basculerSelectionProduit(item)}
                        style={({ pressed }) => [
                          styles.optionLigne,
                          actif && styles.optionActive,
                          pressed && styles.presse,
                        ]}
                      >
                        <View style={[styles.caseACocher, actif && styles.caseACocherActive]}>
                          {actif && <Text style={styles.coche}>✓</Text>}
                        </View>
                        <View style={styles.flex}>
                          <Text style={[styles.optionTexte, actif && styles.optionTexteActif]} numberOfLines={1}>
                            {item.numero_serie}
                          </Text>
                          {!!item.modele && (
                            <Text style={styles.helper} numberOfLines={1}>{item.modele}</Text>
                          )}
                        </View>
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>
            </>
          )}
        </Carte>

        {/* Étape 4 — Ménage bénéficiaire */}
        <Carte style={styles.section}>
          <EnTeteSection
            surtitre="Étape 4"
            titre="Bénéficiaires (ménage importé)"
            description="Recherchez puis sélectionnez un ménage enregistré. Ses informations seront reprises automatiquement dans la distribution."
          />
          {menagesEnCours ? (
            <SkeletonListe lignes={4} libelle="Chargement des ménages" />
          ) : !!erreurMenages ? (
            <Bandeau ton="danger" message={erreurMenages} />
          ) : menages.length === 0 ? (
            <Bandeau ton="alerte" message="Aucun ménage n’est enregistré dans la base de données." />
          ) : (
            <>
              <TextInput
                value={rechercheMenage}
                onChangeText={(valeur) => {
                  setRechercheMenage(valeur);
                  setMenagesAffiches(TRANCHE_MENAGES);
                  setListeMenagesOuverte(true);
                }}
                onFocus={() => setListeMenagesOuverte(true)}
                placeholder={`Rechercher parmi ${menages.length} ménages (nom, CIN, téléphone, fokontany)`}
                placeholderTextColor={couleurs.texteDesactive}
                accessibilityLabel="Rechercher un ménage"
                autoCapitalize="none"
                style={styles.input}
              />
              {menageSelectionne && (
                <Carte plate accent={couleurs.orange} style={styles.menageCarte}>
                  <View style={styles.menageEnTete}>
                    <Text style={styles.productSerial} numberOfLines={2}>{menageSelectionne.nom_complet}</Text>
                    <Pastille libelle="Sélectionné" ton="marque" />
                  </View>
                  <View>
                    <LigneInfo libelle="CIN" valeur={menageSelectionne.cin || 'Non renseignée'} />
                    <LigneInfo libelle="Téléphone" valeur={menageSelectionne.telephone || 'Non renseigné'} />
                    <LigneInfo libelle="Localisation" valeur={localisationMenage} />
                    <LigneInfo libelle="Adresse" valeur={menageSelectionne.adresse || 'Non renseignée'} />
                    <LigneInfo libelle="Taille du ménage" valeur={tailleMenage} derniere />
                  </View>
                </Carte>
              )}
              {listeMenagesOuverte && (
                <ScrollView
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  style={styles.listeDefilante}
                  contentContainerStyle={styles.liste}
                >
                  {menagesFiltres.length === 0 ? (
                    <Text style={styles.helperCentre}>Aucun ménage ne correspond à cette recherche.</Text>
                  ) : (
                    menagesFiltres.slice(0, menagesAffiches).map((menage) => {
                      const actif = menage.id === menageIdSelectionne;
                      return (
                        <Pressable
                          key={menage.id}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: actif }}
                          accessibilityLabel={menage.nom_complet}
                          onPress={() => selectionnerMenage(menage)}
                          style={({ pressed }) => [
                            styles.optionLigne,
                            styles.optionHaut,
                            actif && styles.optionActive,
                            pressed && styles.presse,
                          ]}
                        >
                          <View style={[styles.radio, styles.radioDecale, actif && styles.radioActif]}>
                            {actif && <View style={styles.radioPoint} />}
                          </View>
                          <View style={styles.flex}>
                            <Text style={[styles.optionTexte, actif && styles.optionTexteActif]} numberOfLines={1}>
                              {menage.nom_complet}
                            </Text>
                            <Text style={styles.helper} numberOfLines={1}>
                              {[menage.cin ? `CIN ${menage.cin}` : null, menage.numero_serie ? `N° ${menage.numero_serie}` : null]
                                .filter(Boolean)
                                .join(' · ') || 'Références non renseignées'}
                            </Text>
                            <Text style={styles.helper} numberOfLines={1}>
                              {[menage.localite, menage.commune, menage.district, menage.region]
                                .filter(Boolean)
                                .join(' · ') || 'Localisation non renseignée'}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })
                  )}
                  {menagesFiltres.length > menagesAffiches && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setMenagesAffiches((n) => n + TRANCHE_MENAGES)}
                      style={({ pressed }) => [styles.plusButton, pressed && styles.presse]}
                    >
                      <Text style={styles.plusButtonText}>
                        Afficher {Math.min(TRANCHE_MENAGES, menagesFiltres.length - menagesAffiches)} de plus
                        ({menagesFiltres.length - menagesAffiches} restants sur {menagesFiltres.length})
                      </Text>
                    </Pressable>
                  )}
                </ScrollView>
              )}
            </>
          )}
        </Carte>

        {/* Étape 5 — Preuves */}
        <Carte style={styles.section}>
          <EnTeteSection
            surtitre="Étape 5"
            titre="Preuves photographiques"
            description="Photographiez le bénéficiaire avec le foyer amélioré et la fiche d’émargement signée."
            action={photos.length > 0 ? <Pastille libelle={`${photos.length}`} ton="succes" /> : undefined}
          />
          <View style={styles.photoActions}>
            <Bouton
              titre="Prendre une photo"
              variante="secondaire"
              taille="compact"
              icone="📷"
              onPress={() => setCameraVisible(true)}
              style={styles.flex}
            />
            <Bouton
              titre="Choisir des photos"
              variante="secondaire"
              taille="compact"
              icone="🖼"
              onPress={() => void choisirPhoto()}
              style={styles.flex}
            />
          </View>
          {photos.length === 0 ? (
            <View style={styles.photoVide}>
              <Text style={styles.helperCentre}>Aucune photo justificative jointe.</Text>
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoList}>
              {photos.map((photo, index) => (
                <Pressable
                  key={photo.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Retirer la photo ${index + 1}`}
                  onPress={() => setPhotos((liste) => liste.filter((item) => item.id !== photo.id))}
                  style={({ pressed }) => [styles.photoVignette, pressed && styles.presse]}
                >
                  <Image source={{ uri: photo.uri }} style={styles.photoImage} />
                  <Text style={styles.removeTextCentre}>Retirer</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </Carte>

        {/* Étape 6 — GPS */}
        <Carte style={styles.section}>
          <EnTeteSection
            surtitre="Étape 6"
            titre="Position GPS"
            action={<Pastille libelle={statutGps.libelle} ton={statutGps.ton} />}
          />
          <View style={styles.gpsGrille}>
            <View style={styles.gpsTuile}>
              <Text style={styles.label}>Latitude</Text>
              <Text accessibilityLabel="Latitude GPS" style={styles.gpsValue}>{gpsEnCours ? 'Acquisition…' : coordonnees?.latitude.toFixed(6) || 'Indisponible'}</Text>
            </View>
            <View style={styles.gpsTuile}>
              <Text style={styles.label}>Longitude</Text>
              <Text accessibilityLabel="Longitude GPS" style={styles.gpsValue}>{gpsEnCours ? 'Acquisition…' : coordonnees?.longitude.toFixed(6) || 'Indisponible'}</Text>
            </View>
          </View>
          {coordonnees?.precisionGps !== null && coordonnees?.precisionGps !== undefined &&
            <Text style={styles.helper}>Précision estimée : ± {Math.round(coordonnees.precisionGps)} m</Text>}
          {!!erreurGps && <Bandeau ton="danger" message={erreurGps} />}
        </Carte>

        {!!erreur && <Bandeau ton="danger" message={erreur} />}
        <Bouton
          titre="Enregistrer la distribution"
          onPress={() => void soumettre()}
          chargement={soumissionEnCours}
          pleineLargeur
          style={styles.submitButton}
        />
      </ScrollView>
      <CameraPreuveModal visible={cameraVisible} photos={photos} onChangePhotos={setPhotos} onClose={() => setCameraVisible(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  ecran: { backgroundColor: couleurs.fond },
  container: { padding: espace.lg, gap: espace.lg, backgroundColor: couleurs.fond },
  flex: { flex: 1 },
  enTete: { gap: espace.xs, paddingHorizontal: espace.xs, paddingTop: espace.xs },
  title: { ...typo.affiche },
  intro: { fontSize: 14, lineHeight: 21, color: couleurs.texteSecondaire },
  section: { borderRadius: rayon.lg + 2, padding: espace.lg + 2, gap: espace.md + 2 },

  // Canal
  segment: {
    flexDirection: 'row',
    gap: espace.xs,
    padding: espace.xs,
    backgroundColor: couleurs.surfaceDouce,
    borderRadius: rayon.md,
    borderWidth: 1,
    borderColor: couleurs.bordure,
  },
  segmentButton: {
    flex: 1,
    minHeight: CIBLE_TACTILE,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: espace.sm,
    borderRadius: rayon.sm + 1,
  },
  segmentActive: { backgroundColor: couleurs.encre, ...ombres.douce },
  segmentText: { textAlign: 'center', fontWeight: '600', color: couleurs.texteSecondaire, fontSize: 13 },
  segmentTextActive: { color: couleurs.texteInverse, fontWeight: '700' },
  financeBox: {
    padding: espace.md + 2,
    borderRadius: rayon.md,
    backgroundColor: couleurs.orangeLueur,
    borderWidth: 1,
    borderColor: couleurs.orangePale,
    gap: espace.md,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: CIBLE_TACTILE,
  },
  switchLabel: { ...typo.corpsFort },
  obligatoire: { color: couleurs.orange },
  factureBloc: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: couleurs.orangePale,
    paddingTop: espace.md,
    gap: espace.sm,
  },
  factureLigne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    minHeight: CIBLE_TACTILE - 4,
    paddingHorizontal: espace.md,
    borderRadius: rayon.sm + 2,
    backgroundColor: couleurs.surface,
    borderWidth: 1,
    borderColor: couleurs.bordure,
  },
  factureNom: { flex: 1, fontSize: 13, fontWeight: '600', color: couleurs.texte },

  label: { ...typo.etiquette },
  helper: { ...typo.legende, fontSize: 12.5 },
  helperCentre: { ...typo.legende, textAlign: 'center', paddingVertical: espace.md },

  // Listes de choix (projets, foyers, ménages)
  liste: { gap: espace.sm },
  listeDefilante: { maxHeight: 300 },
  optionLigne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    minHeight: CIBLE_TACTILE + 4,
    paddingHorizontal: espace.md + 2,
    paddingVertical: espace.sm + 2,
    borderRadius: rayon.md,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    backgroundColor: couleurs.surface,
  },
  optionHaut: { alignItems: 'flex-start' },
  optionActive: { borderColor: couleurs.orange, backgroundColor: couleurs.orangeLueur },
  optionTexte: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: couleurs.encreDouce },
  optionTexteActif: { color: couleurs.encre, fontWeight: '700' },
  optionId: { fontSize: 12, fontWeight: '500', color: couleurs.texteDiscret },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: couleurs.bordureForte,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDecale: { marginTop: 2 },
  radioActif: { borderColor: couleurs.orange },
  radioPoint: { width: 10, height: 10, borderRadius: 5, backgroundColor: couleurs.orange },
  caseACocher: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: couleurs.bordureForte,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.surface,
  },
  caseACocherActive: { borderColor: couleurs.orange, backgroundColor: couleurs.orange },
  coche: { color: couleurs.texteInverse, fontSize: 13, fontWeight: '800', lineHeight: 16 },
  bailleurLigne: { gap: espace.xs + 2 },

  input: {
    minHeight: CIBLE_TACTILE + 2,
    borderWidth: 1,
    borderColor: couleurs.bordureForte,
    borderRadius: rayon.md,
    paddingHorizontal: 14,
    fontSize: 15,
    color: couleurs.texte,
    backgroundColor: couleurs.surface,
  },

  // Foyers sélectionnés
  selectionCard: {
    borderRadius: rayon.md,
    backgroundColor: couleurs.fond,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    paddingHorizontal: espace.md + 2,
    paddingVertical: espace.md,
    gap: espace.xs,
  },
  selectionTitre: { ...typo.surtitre, color: couleurs.texteDiscret, marginBottom: espace.xs },
  selectedProductRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    paddingVertical: espace.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: couleurs.bordure,
  },
  productSerial: { flexShrink: 1, fontSize: 16, color: couleurs.encre, fontWeight: '800', letterSpacing: -0.2 },
  retirerPilule: {
    paddingHorizontal: espace.md,
    paddingVertical: espace.xs + 2,
    borderRadius: rayon.pilule,
    backgroundColor: couleurs.dangerFond,
    borderWidth: 1,
    borderColor: couleurs.dangerBordure,
  },
  removeText: { color: couleurs.danger, fontSize: 12.5, fontWeight: '700' },
  removeTextCentre: { textAlign: 'center', color: couleurs.danger, fontSize: 12, fontWeight: '600', paddingTop: espace.xs },

  // Ménage sélectionné
  menageCarte: { gap: espace.xs, backgroundColor: couleurs.surface },
  menageEnTete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espace.sm },
  plusButton: {
    minHeight: CIBLE_TACTILE,
    marginTop: espace.xs,
    paddingHorizontal: espace.md,
    paddingVertical: espace.sm,
    borderRadius: rayon.md,
    borderWidth: 1,
    borderColor: couleurs.bordureForte,
    backgroundColor: couleurs.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusButtonText: { color: couleurs.encre, fontWeight: '700', fontSize: 13, textAlign: 'center' },

  // Preuves
  photoActions: { flexDirection: 'row', gap: espace.sm },
  photoVide: {
    borderRadius: rayon.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: couleurs.bordureForte,
    backgroundColor: couleurs.fond,
  },
  photoList: { gap: espace.md, paddingTop: espace.xs },
  photoVignette: { alignItems: 'center' },
  photoImage: {
    width: 80,
    height: 80,
    borderRadius: rayon.md,
    borderWidth: 1,
    borderColor: couleurs.bordure,
  },

  // GPS
  gpsGrille: { flexDirection: 'row', gap: espace.sm },
  gpsTuile: {
    flex: 1,
    gap: espace.xs,
    padding: espace.md,
    borderRadius: rayon.md,
    backgroundColor: couleurs.fond,
    borderWidth: 1,
    borderColor: couleurs.bordure,
  },
  gpsValue: { fontSize: 16, fontWeight: '700', color: couleurs.encre, fontVariant: ['tabular-nums'] },

  submitButton: { marginTop: espace.xs },
  presse: { opacity: 0.88, transform: [{ scale: 0.985 }] },
});
