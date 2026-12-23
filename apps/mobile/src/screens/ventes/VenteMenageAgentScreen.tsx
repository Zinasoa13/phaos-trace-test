import SyncStatusBanner from '../../components/SyncStatusBanner';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  CameraPreuveModal,
  type PhotoPreuveItem,
} from '../../components/CameraPreuveModal';
import { useGeolocation } from '../../hooks/useGeolocation';
import {
  ventesApi,
  type MenageNonValideItem,
  type MoyenPaiementVente,
  type FichierFactureMobile,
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
  Pastille,
} from '../../components/ui/Elements';
import { CIBLE_TACTILE, couleurs, espace, ombres, rayon, tons, typo } from '../../theme';

/** Nombre de ménages affichés à la fois : la liste complète peut en compter des centaines. */
const TRANCHE_MENAGES = 20;

function nomMenage(m: MenageNonValideItem): string {
  return (
    m.nom_chef_menage ||
    m.anarana_sy_fanampiny_loham_pianakaviana ||
    m.nom ||
    'Ménage'
  );
}

/** Texte sur lequel porte la recherche : nom, téléphone et localisation. */
function texteRechercheMenage(m: MenageNonValideItem): string {
  return [
    m.nom_chef_menage,
    m.anarana_sy_fanampiny_loham_pianakaviana,
    m.nom,
    m.telephone,
    m.laharana_telefaonina,
    m.fokontany,
    m.village,
    m.commune,
    m.region,
    m.faritra,
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase();
}

/** En-tête d'étape d'une carte du formulaire (numéro ou pictogramme). */
function TitreEtape({
  repere,
  titre,
  action,
}: {
  repere: string;
  titre: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.etape}>
      <View style={styles.etapeNumero}>
        <Text style={styles.etapeNumeroTexte}>{repere}</Text>
      </View>
      <Text accessibilityRole="header" style={styles.etapeTitre} numberOfLines={2}>
        {titre}
      </Text>
      {action}
    </View>
  );
}

export const VenteMenageAgentScreen: React.FC = () => {
  const {
    coordonnees,
    enChargement: gpsLoading,
    erreur: gpsError,
    rafraichirPosition,
  } = useGeolocation();

  const [menages, setMenages] = useState<MenageNonValideItem[]>([]);
  const [loadingMenages, setLoadingMenages] = useState(true);
  const [selectedMenageId, setSelectedMenageId] = useState<string | null>(null);
  const [rechercheMenage, setRechercheMenage] = useState('');
  const [menagesAffiches, setMenagesAffiches] = useState(TRANCHE_MENAGES);
  const [regionSaisie, setRegionSaisie] = useState('');

  const [numerosSerieText, setNumerosSerieText] = useState('');
  const [prixUnitaire, setPrixUnitaire] = useState('');
  const [moyenPaiement] = useState<MoyenPaiementVente>('ESPECES');
  const [photos, setPhotos] = useState<PhotoPreuveItem[]>([]);
  const [cameraVisible, setCameraVisible] = useState(false);
  const [facturePaiement, setFacturePaiement] = useState<FichierFactureMobile | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);

  const chargerMenages = useCallback(async () => {
    setLoadingMenages(true);
    setErreur(null);
    try {
      const list = await ventesApi.listerMenagesNonValides();
      setMenages(list);
      if (list.length > 0 && !selectedMenageId) {
        setSelectedMenageId(list[0].id);
      }
    } catch (err: unknown) {
      setErreur(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les ménages non validés.',
      );
    } finally {
      setLoadingMenages(false);
    }
  }, [selectedMenageId]);

  useEffect(() => {
    void chargerMenages();
  }, [chargerMenages]);

  const handleSoumettre = async () => {
    setErreur(null);
    setSucces(null);

    if (!selectedMenageId) {
      setErreur('Veuillez sélectionner un ménage en attente de validation.');
      return;
    }
    const menageSelectionne = menages.find(
      (menage) => menage.id === selectedMenageId,
    );
    const region =
      regionSaisie.trim() ||
      menageSelectionne?.faritra?.trim() ||
      menageSelectionne?.region?.trim();
    if (!region) {
      setErreur('La région du ménage est requise pour enregistrer la vente.');
      return;
    }
    if (!coordonnees) {
      setErreur('La position GPS est requise.');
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
      const compressees = photos.length > 0 ? await compresserImages(photos) : [];
      const resultat = await ventesApi.creerVenteMenageAgent({
        menage_id: selectedMenageId,
        region,
        numeros_serie: numerosSerie.length > 0 ? numerosSerie : undefined,
        prix_unitaire: prix,
        moyen_paiement: moyenPaiement,
        latitude: coordonnees.latitude,
        longitude: coordonnees.longitude,
        photos_urls: compressees.map((p) => p.uri),
        facture_paiement: facturePaiement || undefined,
      });

      if (estResultatEnAttente(resultat)) {
        setSucces(`Vente enregistrée sur le téléphone, en attente d'envoi. ${resultat.message}`);
        Alert.alert(
          'Vente en attente',
          'Pas de réseau : la vente sera envoyée automatiquement au retour de la connexion.',
        );
      } else {
        setSucces('Vente ménage validée avec succès.');
        Alert.alert('Vente validée', 'Le ménage a été marqué comme validé.');
      }
      setNumerosSerieText('');
      setPrixUnitaire('');
      setPhotos([]);
      setFacturePaiement(null);
      setSelectedMenageId(null);
      setRechercheMenage('');
      setMenagesAffiches(TRANCHE_MENAGES);
      setRegionSaisie('');
      await chargerMenages();
    } catch (err: unknown) {
      setErreur(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la validation de la vente ménage.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const choisirFacture = async () => {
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
      setErreur(null);
    } catch (error) {
      setErreur(error instanceof Error ? error.message : 'Impossible de préparer la facture.');
    }
  };

  const menageCourant = menages.find((menage) => menage.id === selectedMenageId);
  const menagesFiltres = useMemo(() => {
    const filtre = rechercheMenage.trim().toLocaleLowerCase();
    if (!filtre) return menages;
    return menages.filter((m) => texteRechercheMenage(m).includes(filtre));
  }, [menages, rechercheMenage]);
  // Le ménage choisi reste visible en tête, même s'il est loin dans la liste.
  const menagesVisibles = useMemo(() => {
    const tranche = menagesFiltres.slice(0, menagesAffiches);
    if (menageCourant && !tranche.some((m) => m.id === menageCourant.id)) {
      return [menageCourant, ...tranche];
    }
    return tranche;
  }, [menagesFiltres, menagesAffiches, menageCourant]);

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
        titre="Vente à un ménage"
        description="Sélectionnez un ménage au statut « Non validée » et finalisez la vente."
      />

      {erreur ? <Bandeau ton="danger" message={erreur} /> : null}

      {succes ? <Bandeau ton="succes" message={succes} /> : null}

      <Carte>
        <TitreEtape
          repere="1"
          titre={`Ménages en attente (${menages.length})`}
          action={
            <Bouton
              titre="Actualiser"
              variante="fantome"
              taille="compact"
              icone="↻"
              onPress={() => void chargerMenages()}
            />
          }
        />

        {loadingMenages ? (
          <SkeletonListe lignes={4} sousLignes={1} libelle="Chargement des ménages en attente" />
        ) : menages.length === 0 ? (
          <EtatVide icone="⌂" titre="Aucun ménage au statut « Non validée »." />
        ) : (
          <>
          <ChampTexte
            libelle="Rechercher un ménage"
            value={rechercheMenage}
            onChangeText={(valeur) => {
              setRechercheMenage(valeur);
              setMenagesAffiches(TRANCHE_MENAGES);
            }}
            placeholder={`Parmi ${menages.length} ménages : nom, téléphone, fokontany…`}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {menagesFiltres.length === 0 ? (
            <EtatVide icone="⌕" titre="Aucun ménage ne correspond à cette recherche." />
          ) : null}
          <View accessibilityRole="radiogroup" style={styles.liste}>
            {menagesVisibles.map((m) => {
              const selected = m.id === selectedMenageId;
              const nom = nomMenage(m);
              const tel = m.telephone || m.laharana_telefaonina || '—';
              const lieu = m.fokontany || m.village || m.commune || '—';
              return (
                <Pressable
                  key={m.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, checked: selected }}
                  accessibilityLabel={`${nom}, ${lieu}`}
                  onPress={() => setSelectedMenageId(m.id)}
                  style={({ pressed }) => [
                    styles.menageItem,
                    selected && styles.menageItemSelected,
                    pressed && styles.presse,
                  ]}
                >
                  <View style={[styles.radio, selected && styles.radioActif]}>
                    {selected ? <View style={styles.radioPoint} /> : null}
                  </View>
                  <View style={styles.menageTextes}>
                    <Text style={styles.menageName} numberOfLines={1}>
                      {nom}
                    </Text>
                    <Text style={styles.menageMeta} numberOfLines={1}>
                      Tél : {tel} · {lieu}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          {menagesFiltres.length > menagesAffiches ? (
            <Bouton
              titre={`Afficher ${Math.min(TRANCHE_MENAGES, menagesFiltres.length - menagesAffiches)} de plus (${menagesFiltres.length - menagesAffiches} restants sur ${menagesFiltres.length})`}
              variante="fantome"
              taille="compact"
              onPress={() => setMenagesAffiches((n) => n + TRANCHE_MENAGES)}
            />
          ) : null}
          </>
        )}

        <View style={styles.separateur} />

        <ChampTexte
          libelle="Région du ménage"
          obligatoire
          value={regionSaisie}
          onChangeText={setRegionSaisie}
          placeholder={
            menageCourant?.faritra ||
            menageCourant?.region ||
            'ex: Analamanga'
          }
        />
      </Carte>

      <Carte>
        <TitreEtape repere="2" titre="Produits & Prix" />
        <ScanProduitInline
          libelle="Scanner le QR code d’un foyer"
          onNumeroSerie={(numero) =>
            setNumerosSerieText((texte) => ajouterNumeroSerie(texte, numero))
          }
        />
        <ChampTexte
          libelle="Numéro(s) de série du foyer"
          value={numerosSerieText}
          onChangeText={setNumerosSerieText}
          placeholder="ex: PT-002-000077"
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
      </Carte>

      <Carte>
        <View style={styles.factureEntete}>
          <View style={styles.factureTitre}>
            <TitreEtape repere="▤" titre="Facture de paiement" />
          </View>
          <Pastille libelle="Facultative" ton={facturePaiement ? 'succes' : 'neutre'} />
        </View>
        <Text style={styles.aide}>
          Vous pouvez soumettre la vente sans ce document. Son absence créera une anomalie « Manque de preuves — Facture de paiement ».
        </Text>
        {facturePaiement ? (
          <View style={styles.fichier}>
            <View style={styles.fichierIcone}>
              <Text style={styles.fichierIconeTexte}>✓</Text>
            </View>
            <Text style={styles.fichierNom} numberOfLines={1} ellipsizeMode="middle">
              {facturePaiement.name}
            </Text>
            <Bouton
              titre="Retirer"
              variante="danger"
              taille="compact"
              accessibilityLabel="Retirer la facture de paiement"
              onPress={() => setFacturePaiement(null)}
            />
          </View>
        ) : (
          <Bouton
            titre="Ajouter la facture de paiement"
            variante="secondaire"
            icone="＋"
            pleineLargeur
            onPress={() => void choisirFacture()}
          />
        )}
      </Carte>

      <Carte>
        <TitreEtape
          repere="3"
          titre={`Preuves photo (${photos.length})`}
          action={
            <Bouton
              titre="Ajouter une photo"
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
            <Text style={styles.muted}>Optionnel ou preuve de remise.</Text>
          </View>
        )}
      </Carte>

      <Carte>
        <TitreEtape
          repere="4"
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
        titre="Valider la vente ménage"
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

export default VenteMenageAgentScreen;

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: couleurs.fond },
  container: {
    padding: espace.lg,
    paddingTop: espace.xl,
    gap: espace.lg,
    paddingBottom: espace.xxxl + espace.lg,
  },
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

  separateur: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: couleurs.bordure,
    marginVertical: espace.xs,
  },
  aide: { ...typo.legende, color: couleurs.texteSecondaire, lineHeight: 19 },

  // Liste des ménages
  liste: { gap: espace.sm },
  menageItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    minHeight: 60,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: rayon.md,
    paddingHorizontal: espace.md,
    paddingVertical: espace.sm + 2,
    backgroundColor: couleurs.surface,
  },
  menageItemSelected: {
    borderColor: couleurs.orange,
    backgroundColor: couleurs.orangeLueur,
    ...ombres.douce,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: couleurs.bordureForte,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.surface,
  },
  radioActif: { borderColor: couleurs.orange },
  radioPoint: { width: 10, height: 10, borderRadius: 5, backgroundColor: couleurs.orange },
  menageTextes: { flex: 1, gap: 2 },
  menageName: { ...typo.corpsFort },
  menageMeta: { fontSize: 12.5, lineHeight: 17, color: couleurs.texteDiscret },

  // Facture
  factureEntete: { flexDirection: 'row', alignItems: 'center', gap: espace.sm },
  factureTitre: { flex: 1 },
  fichier: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    minHeight: CIBLE_TACTILE + 8,
    borderRadius: rayon.md,
    borderWidth: 1,
    borderColor: tons.succes.bordure,
    backgroundColor: tons.succes.fond,
    paddingHorizontal: espace.md,
    paddingVertical: espace.sm,
  },
  fichierIcone: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: couleurs.succes,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fichierIconeTexte: { color: couleurs.texteInverse, fontSize: 14, fontWeight: '800' },
  fichierNom: { flex: 1, fontSize: 13, fontWeight: '600', color: couleurs.texte },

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
    justifyContent: 'center',
    gap: espace.sm + 2,
    minHeight: CIBLE_TACTILE,
    borderRadius: rayon.md,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    backgroundColor: couleurs.surfaceDouce,
    paddingHorizontal: espace.md,
    paddingVertical: espace.sm + 2,
  },
  gpsOk: { justifyContent: 'flex-start', backgroundColor: tons.succes.fond, borderColor: tons.succes.bordure },
  gpsKo: { justifyContent: 'flex-start', backgroundColor: tons.danger.fond, borderColor: tons.danger.bordure },
  gpsPoint: { width: 8, height: 8, borderRadius: 4 },
  gpsPointOk: { backgroundColor: couleurs.succes },
  gpsPointKo: { backgroundColor: couleurs.dangerVif },
  gpsText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.3, color: couleurs.succes },
  errorText: { flex: 1, fontSize: 13, lineHeight: 18, color: couleurs.danger },
});
