import { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { distributionsApi } from '../services/distributions.api';
import { useAuthStore } from '../store/auth.store';
import {
  SubscriptionBlockedBanner,
  SubscriptionBlockedGuard,
} from '../components/SubscriptionBlockedBanner';
import { SubscriptionStatusHeader } from '../components/SubscriptionStatusHeader';
import { Bouton } from '../components/ui/Bouton';
import { Carte } from '../components/ui/Elements';
import { CIBLE_TACTILE, couleurs, espace, rayon, typo } from '../theme';
import { CadreVisee } from '../components/ui/CadreVisee';

/**
 * Écran dédié au RESPONSABLE ENTREPRISE (client soumis à l'abonnement de 30 jours).
 * Permet le scan QR et la recherche directe par numéro de série, et bloque l'accès
 * dès que l'abonnement est expiré ou inactif (403 SUBSCRIPTION_EXPIRED).
 */
export default function CompanyScanScreen() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraActive, setCameraActive] = useState(false);
  const [numeroSerie, setNumeroSerie] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(
    'Scannez un QR code ou saisissez un numéro de série pour consulter l’équipement.',
  );

  const subscriptionBlocked = useAuthStore((s) => s.subscriptionBlocked);
  const subscriptionBlockedMessage = useAuthStore(
    (s) => s.subscriptionBlockedMessage,
  );
  const clearSubscriptionBlocked = useAuthStore(
    (s) => s.clearSubscriptionBlocked,
  );

  async function rechercherEquipement(rawQuery: string) {
    const query = rawQuery.trim();
    if (subscriptionBlocked || loading || !query) {
      if (!query) {
        setFeedback('Veuillez saisir ou scanner un code / numéro de série.');
      }
      return;
    }

    setLoading(true);
    setCameraActive(false);
    setFeedback(`Recherche de l’équipement « ${query} »…`);

    try {
      const produit = await distributionsApi.resoudreProduit(query);
      router.push({
        pathname: '/products/[id]',
        params: { id: produit.id },
      });
    } catch (e: unknown) {
      const msg =
        e instanceof Error && e.message.trim().length > 0
          ? e.message
          : 'Équipement introuvable ou vérification impossible.';
      setFeedback(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleCamera() {
    if (subscriptionBlocked) return;
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setFeedback('Autorisation caméra refusée.');
        return;
      }
    }
    setCameraActive((prev) => !prev);
  }

  if (subscriptionBlocked) {
    return (
      <View style={styles.ecran}>
        <View style={styles.container}>
          <SubscriptionStatusHeader />
          <View style={styles.entete}>
            <Text style={styles.headerBadgeText} numberOfLines={1}>
              RESPONSABLE ENTREPRISE • SCAN & RECHERCHE SÉRIE
            </Text>
            <Text accessibilityRole="header" style={styles.title}>Contrôle & Recherche Équipement</Text>
          </View>
          <SubscriptionBlockedBanner
            blocked={subscriptionBlocked}
            message={subscriptionBlockedMessage ?? undefined}
            onRetry={clearSubscriptionBlocked}
          />
        </View>
      </View>
    );
  }

  const inactif = loading || subscriptionBlocked;

  return (
    <ScrollView
      style={styles.ecran}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <SubscriptionStatusHeader />
      <View style={styles.entete}>
        <Text style={styles.headerBadgeText} numberOfLines={1}>
          RESPONSABLE ENTREPRISE • SCAN & RECHERCHE SÉRIE
        </Text>
        <Text accessibilityRole="header" style={styles.title}>Contrôle & Recherche Équipement</Text>
      </View>

      <SubscriptionBlockedGuard
        blocked={subscriptionBlocked}
        message={subscriptionBlockedMessage ?? undefined}
        onRetry={clearSubscriptionBlocked}
      >
        <Carte>
          <Text style={styles.label}>Recherche directe par numéro de série</Text>
          <View style={styles.searchRow}>
            <TextInput
              value={numeroSerie}
              onChangeText={setNumeroSerie}
              placeholder="Ex. SN-PHAOS-2026-001"
              placeholderTextColor={couleurs.texteDesactive}
              accessibilityLabel="Numéro de série"
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="search"
              editable={!loading && !subscriptionBlocked}
              onSubmitEditing={() => void rechercherEquipement(numeroSerie)}
              style={[styles.input, inactif && styles.inputInactif]}
            />
            <Bouton
              titre="Rechercher"
              variante="sombre"
              taille="compact"
              chargement={loading}
              desactive={subscriptionBlocked}
              onPress={() => void rechercherEquipement(numeroSerie)}
              style={styles.searchButton}
            />
          </View>
        </Carte>

        <View style={styles.separateur}>
          <View style={styles.separateurLigne} />
          <Text style={styles.separateurTexte}>ou</Text>
          <View style={styles.separateurLigne} />
        </View>

        <Bouton
          titre={cameraActive ? 'Fermer le scanner QR' : 'Scanner un QR code'}
          variante={cameraActive ? 'secondaire' : 'primaire'}
          icone={cameraActive ? '✕' : '▦'}
          desactive={inactif}
          pleineLargeur
          onPress={() => void handleToggleCamera()}
        />

        {cameraActive && permission?.granted && (
          <View style={styles.cameraWrapper}>
            <CameraView
              style={styles.camera}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={
                loading || subscriptionBlocked
                  ? undefined
                  : ({ data }) => void rechercherEquipement(data)
              }
            />
            <CadreVisee mode="qr" etat={loading ? 'detecte' : 'recherche'} />
          </View>
        )}

        <View style={styles.feedbackCarte}>
          <View style={[styles.feedbackPoint, loading && styles.feedbackPointActif]} />
          <Text accessibilityLiveRegion="polite" style={styles.feedback}>
            {feedback}
          </Text>
        </View>
      </SubscriptionBlockedGuard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: couleurs.fond },
  container: { flexGrow: 1, padding: espace.lg, paddingBottom: espace.xxxl, gap: espace.lg },
  entete: { gap: espace.xs, marginTop: espace.xs },
  headerBadgeText: typo.surtitre,
  title: typo.affiche,
  label: typo.etiquette,
  searchRow: { flexDirection: 'row', gap: espace.sm, alignItems: 'stretch' },
  input: {
    flex: 1,
    minHeight: CIBLE_TACTILE,
    backgroundColor: couleurs.fond,
    borderWidth: 1,
    borderColor: couleurs.bordureForte,
    borderRadius: rayon.md,
    paddingHorizontal: 14,
    fontSize: 15,
    color: couleurs.texte,
  },
  inputInactif: { backgroundColor: couleurs.surfaceDouce, color: couleurs.texteDiscret },
  searchButton: { minHeight: CIBLE_TACTILE, borderRadius: rayon.md },
  separateur: { flexDirection: 'row', alignItems: 'center', gap: espace.md, paddingHorizontal: espace.xs },
  separateurLigne: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: couleurs.bordureForte },
  separateurTexte: { ...typo.legende, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 },
  cameraWrapper: {
    height: 280,
    borderRadius: rayon.xl,
    overflow: 'hidden',
    backgroundColor: couleurs.encre,
  },
  camera: { flex: 1 },
  feedbackCarte: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    backgroundColor: couleurs.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: couleurs.bordure,
    borderRadius: rayon.md,
    paddingHorizontal: espace.lg,
    paddingVertical: espace.md,
  },
  feedbackPoint: { width: 8, height: 8, borderRadius: 4, backgroundColor: couleurs.texteDesactive },
  feedbackPointActif: { backgroundColor: couleurs.orange },
  feedback: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: couleurs.texteSecondaire,
  },
});
