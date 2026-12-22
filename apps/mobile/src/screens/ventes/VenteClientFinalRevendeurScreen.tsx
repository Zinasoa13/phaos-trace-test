import SyncStatusBanner from '../../components/SyncStatusBanner';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGeolocation } from '../../hooks/useGeolocation';
import { useAuthStore } from '../../store/auth.store';
import {
  ventesApi,
  type MoyenPaiementVente,
} from '../../services/ventes.api';
import { estResultatEnAttente } from '../../services/mouvement-sync.service';
import { ScanProduitInline } from '../../components/produit/ScanProduitInline';
import { FicheProduitMini } from '../../components/produit/FicheProduitMini';
import { Bouton } from '../../components/ui/Bouton';
import { Bandeau, Carte, ChampTexte, LigneInfo, Segment } from '../../components/ui/Elements';
import { CIBLE_TACTILE, couleurs, espace, rayon, tons, typo } from '../../theme';

const MOYENS_PAIEMENT: Array<{ value: MoyenPaiementVente; label: string }> = [
  { value: 'ESPECES', label: 'Espèces' },
  { value: 'ARGENT_MOBILE', label: 'Argent Mobile' },
  { value: 'VIREMENT', label: 'Virement' },
];

/** En-tête de section d'une carte du formulaire. */
function TitreCarte({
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
      <Text accessibilityRole="header" style={styles.etapeTitre} numberOfLines={1}>
        {titre}
      </Text>
      {action}
    </View>
  );
}

export const VenteClientFinalRevendeurScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const logout = useAuthStore((s) => s.logout);
  const {
    coordonnees,
    enChargement: gpsLoading,
    erreur: gpsError,
    rafraichirPosition,
  } = useGeolocation();

  const [qrCodeFoyer, setQrCodeFoyer] = useState('');
  const [nomAcheteur, setNomAcheteur] = useState('');
  const [telephoneAcheteur, setTelephoneAcheteur] = useState('');
  const [villageFokontany, setVillageFokontany] = useState('');
  const [region, setRegion] = useState('');
  const [tailleMenage, setTailleMenage] = useState('');
  const [prixUnitaire, setPrixUnitaire] = useState('');
  const [moyenPaiement, setMoyenPaiement] =
    useState<MoyenPaiementVente>('ESPECES');

  const [submitting, setSubmitting] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);

  const handleLogout = async () => {
    await logout();
    router.replace('/LoginScreen' as Href);
  };

  const handleEnregistrerVente = async () => {
    setErreur(null);
    setSucces(null);

    if (!qrCodeFoyer.trim()) {
      setErreur('Veuillez saisir le numéro de série ou scanner le QR code du foyer.');
      return;
    }
    if (
      !nomAcheteur.trim() ||
      !telephoneAcheteur.trim() ||
      !villageFokontany.trim() ||
      !region.trim()
    ) {
      setErreur(
        "Le nom de l'acheteur, le téléphone, le Village / Fokontany et la région sont obligatoires.",
      );
      return;
    }
    if (!coordonnees) {
      setErreur(
        'Coordonnées GPS requises. Appuyez sur « Utiliser ma position ».',
      );
      return;
    }

    const prix = Number((prixUnitaire || '0').replace(',', '.'));
    const taille = tailleMenage.trim()
      ? Number.parseInt(tailleMenage.trim(), 10)
      : undefined;

    setSubmitting(true);
    try {
      const resultat = await ventesApi.creerVenteMenageRevendeur({
        qr_code_foyer: qrCodeFoyer.trim(),
        nom_acheteur: nomAcheteur.trim(),
        telephone_acheteur: telephoneAcheteur.trim(),
        adresse_village_fokontany: villageFokontany.trim(),
        region: region.trim(),
        taille_menage:
          typeof taille === 'number' && Number.isFinite(taille) && taille > 0
            ? taille
            : undefined,
        prix_unitaire: Number.isFinite(prix) && prix >= 0 ? prix : 0,
        moyen_paiement: moyenPaiement,
        latitude: coordonnees.latitude,
        longitude: coordonnees.longitude,
      });

      if (estResultatEnAttente(resultat)) {
        setSucces(`Vente enregistrée sur le téléphone, en attente d'envoi. ${resultat.message}`);
        Alert.alert(
          'Vente en attente',
          'Pas de réseau : la vente sera envoyée automatiquement au retour de la connexion.',
        );
      } else {
        setSucces('Vente enregistrée avec succès.');
        Alert.alert(
          'Vente enregistrée',
          `Le foyer ${qrCodeFoyer.trim()} a été vendu à ${nomAcheteur.trim()}.`,
        );
      }
      setQrCodeFoyer('');
      setNomAcheteur('');
      setTelephoneAcheteur('');
      setVillageFokontany('');
      setRegion('');
      setTailleMenage('');
      setPrixUnitaire('');
    } catch (err: unknown) {
      setErreur(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'enregistrement de la vente.",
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
      contentContainerStyle={{ paddingBottom: insets.bottom + espace.xxxl }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.hero, { paddingTop: insets.top + espace.lg }]}>
        <View style={styles.heroLueur} pointerEvents="none" />
        <View style={styles.topRow}>
          <View style={styles.badge}>
            <View style={styles.badgePoint} />
            <Text style={styles.badgeTexte}>REVENDEUR PHAOS</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Se déconnecter"
            hitSlop={8}
            onPress={() => void handleLogout()}
            style={({ pressed }) => [styles.logoutBtn, pressed && styles.presse]}
          >
            <Text style={styles.logoutText}>Déconnexion</Text>
          </Pressable>
        </View>

        <Text accessibilityRole="header" style={styles.heroTitre}>
          Enregistrer une vente
        </Text>
        <Text style={styles.heroSousTitre}>
          Scannez le QR code ou saisissez le numéro de série du foyer, puis identifiez l&apos;acheteur.
        </Text>
      </View>

      <View style={styles.container}>
        {erreur ? <Bandeau ton="danger" message={erreur} /> : null}

        {succes ? <Bandeau ton="succes" message={succes} /> : null}

        <Carte>
          <TitreCarte repere="1" titre="Foyer" />
          <ScanProduitInline onNumeroSerie={setQrCodeFoyer} />
          <ChampTexte
            libelle="Numéro de série du foyer"
            obligatoire
            value={qrCodeFoyer}
            onChangeText={setQrCodeFoyer}
            placeholder="ex: PM463 (ou scannez le QR code)"
            autoCapitalize="characters"
          />
          <FicheProduitMini
            numeroSerie={qrCodeFoyer}
            avertissement={(produit) =>
              produit.codeQr?.statut === 'bloque'
                ? 'Le QR code de ce foyer est bloqué.'
                : null
            }
          />
        </Carte>

        <Carte>
          <TitreCarte repere="2" titre="Acheteur" />
          <ChampTexte
            libelle="Nom de l'acheteur"
            obligatoire
            value={nomAcheteur}
            onChangeText={setNomAcheteur}
            placeholder="Nom complet"
            autoCapitalize="words"
          />

          <ChampTexte
            libelle="Téléphone"
            obligatoire
            keyboardType="phone-pad"
            value={telephoneAcheteur}
            onChangeText={setTelephoneAcheteur}
            placeholder="+261 34 00 000 00"
          />

          <ChampTexte
            libelle="Village / Fokontany"
            obligatoire
            value={villageFokontany}
            onChangeText={setVillageFokontany}
            placeholder="Village / Fokontany"
          />

          <View style={styles.ligneChamps}>
            <ChampTexte
              libelle="Région"
              obligatoire
              value={region}
              onChangeText={setRegion}
              placeholder="ex: Analamanga"
              conteneurStyle={styles.champLarge}
            />
            <ChampTexte
              libelle="Taille du ménage"
              keyboardType="number-pad"
              value={tailleMenage}
              onChangeText={setTailleMenage}
              placeholder="ex: 5"
              conteneurStyle={styles.champEtroit}
            />
          </View>
        </Carte>

        <Carte>
          <TitreCarte repere="3" titre="Paiement" />
          <ChampTexte
            libelle="Prix unitaire (Ar)"
            keyboardType="numeric"
            value={prixUnitaire}
            onChangeText={setPrixUnitaire}
            placeholder="ex: 50000"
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
          <TitreCarte
            repere="4"
            titre="Localisation GPS"
            action={
              <Bouton
                titre="Utiliser ma position"
                variante="secondaire"
                taille="compact"
                icone="◎"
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
              <LigneInfo libelle="Latitude" valeur={coordonnees.latitude.toFixed(6)} />
              <LigneInfo
                libelle="Longitude"
                valeur={coordonnees.longitude.toFixed(6)}
                derniere
              />
            </View>
          ) : (
            <View style={[styles.gpsBloc, styles.gpsKo]} accessibilityRole="alert">
              <View style={styles.gpsPointKo} />
              <Text style={styles.errorText}>
                {gpsError || 'Position GPS non détectée'}
              </Text>
            </View>
          )}
        </Carte>

        <Bouton
          titre="Enregistrer la vente"
          chargement={submitting}
          pleineLargeur
          onPress={() => void handleEnregistrerVente()}
        />
      </View>
    </ScrollView>
    </>
  );
};

export default VenteClientFinalRevendeurScreen;

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: couleurs.fond },
  container: { paddingHorizontal: espace.lg, paddingTop: espace.xl, gap: espace.lg },
  presse: { opacity: 0.85, transform: [{ scale: 0.985 }] },

  // En-tête « hero »
  hero: {
    backgroundColor: couleurs.encre,
    paddingHorizontal: espace.xl,
    paddingBottom: espace.xxxl,
    borderBottomLeftRadius: rayon.xl + 6,
    borderBottomRightRadius: rayon.xl + 6,
    overflow: 'hidden',
    gap: espace.sm,
  },
  heroLueur: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    right: -90,
    top: -70,
    backgroundColor: 'rgba(234, 88, 12, 0.22)',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: espace.md,
    marginBottom: espace.lg,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: espace.md,
    paddingVertical: 6,
    borderRadius: rayon.pilule,
    backgroundColor: 'rgba(234, 88, 12, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(251, 146, 60, 0.35)',
  },
  badgePoint: { width: 6, height: 6, borderRadius: 3, backgroundColor: couleurs.orangeClair },
  badgeTexte: { color: couleurs.orangeClair, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2 },
  logoutBtn: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: rayon.pilule,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  logoutText: { color: couleurs.bordure, fontSize: 12.5, fontWeight: '700' },
  heroTitre: { ...typo.affiche, color: couleurs.texteInverse },
  heroSousTitre: { fontSize: 14, lineHeight: 20, color: couleurs.texteInverseDoux },

  // En-tête de carte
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

  champ: { gap: 6 },
  ligneChamps: { flexDirection: 'row', alignItems: 'flex-end', gap: espace.md },
  champLarge: { flex: 3 },
  champEtroit: { flex: 2 },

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
    paddingVertical: espace.xs,
  },
  gpsOk: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 0,
    backgroundColor: tons.succes.fond,
    borderColor: tons.succes.bordure,
  },
  gpsKo: {
    justifyContent: 'flex-start',
    paddingVertical: espace.sm + 2,
    backgroundColor: tons.danger.fond,
    borderColor: tons.danger.bordure,
  },
  gpsPointKo: { width: 8, height: 8, borderRadius: 4, backgroundColor: couleurs.dangerVif },
  errorText: { flex: 1, fontSize: 13, lineHeight: 18, color: couleurs.danger },
});
