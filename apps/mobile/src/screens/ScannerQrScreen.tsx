import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { distributionsApi } from '../services/distributions.api';
import { Bouton } from '../components/ui/Bouton';
import { Carte } from '../components/ui/Elements';
import { couleurs, espace, rayon, typo } from '../theme';
import { CadreVisee } from '../components/ui/CadreVisee';

/**
 * Écran de scan QR réservé aux AGENTS TERRAINS qui enregistrent les mouvements
 * des produits (distribution, réception).
 * Les agents terrains ne sont pas soumis au verrouillage d'abonnement client.
 */

interface ScannerQrScreenProps {
  route?: { params?: { mode?: string } };
  navigation?: {
    navigate: (
      route: 'Distribution',
      params: { productId: string; numeroSerie: string; modele: string },
    ) => void;
  };
}

export default function ScannerQrScreen({
  route,
  navigation,
}: ScannerQrScreenProps = {}) {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const modeDistribution =
    mode === 'distribution' || route?.params?.mode === 'distribution';
  const [permission, requestPermission] = useCameraPermissions();
  const [message, setMessage] = useState(
    'Agent terrain : cadrez le QR code du produit pour enregistrer le mouvement.',
  );
  const [rechercheEnCours, setRechercheEnCours] = useState(false);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Dernier code en échec : ignoré quelques secondes pour éviter que la caméra
  // relise le même QR en boucle (« Vérification… » / « Produit non trouvé »).
  const dernierEchec = useRef<{ code: string; jusqua: number } | null>(null);

  async function decoder(code: string) {
    if (rechercheEnCours || !code) return;
    const echec = dernierEchec.current;
    if (echec && echec.code === code && Date.now() < echec.jusqua) return;
    setRechercheEnCours(true);
    setMessage('Vérification du produit en cours…');

    try {
      // « Disponible uniquement » ne concerne que la distribution : pour les
      // autres mouvements, un foyer vendu ou distribué doit être reconnu.
      const produit = await distributionsApi.resoudreProduit(
        code.trim(),
        modeDistribution,
      );
      dernierEchec.current = null;
      if (modeDistribution && navigation) {
        navigation.navigate('Distribution', {
          productId: produit.id,
          numeroSerie: produit.numero_serie,
          modele: produit.modele,
        });
      } else if (modeDistribution) {
        router.replace({
          pathname: '/distributions/new',
          params: {
            productId: produit.id,
            numeroSerie: produit.numero_serie,
            modele: produit.modele,
          },
        } as never);
      } else {
        router.push({
          pathname: '/products/[id]',
          params: { id: produit.id },
        });
      }
    } catch (e: unknown) {
      const messageErreur =
        e instanceof Error && e.message.trim().length > 0
          ? e.message
          : 'Impossible de vérifier ce code.';
      setMessage(
        messageErreur === 'Produit non trouvé' && modeDistribution
          ? 'Ce foyer n’est pas disponible pour une distribution (ou introuvable). Éloignez la caméra pour scanner un autre QR.'
          : messageErreur || 'Impossible de vérifier ce code.',
      );
      dernierEchec.current = { code, jusqua: Date.now() + 4000 };
      setRechercheEnCours(false);
    }
  }

  if (!permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={couleurs.orange} />
        <Text style={styles.centerTexte}>Chargement des autorisations caméra…</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Carte style={styles.permissionCarte}>
          <View style={styles.permissionIcone}>
            <Text style={styles.permissionIconeTexte}>◉</Text>
          </View>
          <Text style={styles.permissionSurtitre}>Caméra requise</Text>
          <Text style={styles.permissionMessage}>
            L’accès à la caméra est nécessaire pour scanner un produit sur le terrain.
          </Text>
          <Bouton
            titre="Autoriser la caméra"
            pleineLargeur
            onPress={() => void requestPermission()}
          />
        </Carte>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom + espace.lg }]}>
      <View style={styles.entete}>
        <View style={styles.headerBadge}>
          <View style={styles.headerBadgePoint} />
          <Text style={styles.headerBadgeText} numberOfLines={1}>AGENT TERRAIN • MOUVEMENTS PRODUITS</Text>
        </View>
        <Text accessibilityRole="header" style={styles.title}>
          {modeDistribution
            ? 'Scanner l’équipement à distribuer'
            : 'Scanner un produit (mouvement)'}
        </Text>
      </View>
      <View style={styles.cadreCamera}>
        <CameraView
          style={styles.camera}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={
            rechercheEnCours ? undefined : ({ data }) => void decoder(data)
          }
        />
        {/* Cadre de visée animé ; passe au vert pendant la vérification. */}
        <CadreVisee mode="qr" etat={rechercheEnCours ? 'detecte' : 'recherche'} />
        {rechercheEnCours && (
          <View style={styles.voileRecherche} pointerEvents="none">
            <ActivityIndicator color={couleurs.texteInverse} size="large" />
          </View>
        )}
      </View>
      <View style={styles.messageCarte}>
        <View style={[styles.messagePoint, rechercheEnCours && styles.messagePointActif]} />
        <Text accessibilityLiveRegion="polite" style={styles.message}>
          {message}
        </Text>
      </View>
    </View>
  );
}


const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: espace.lg,
    paddingTop: espace.lg,
    gap: espace.lg,
    backgroundColor: couleurs.encre,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: espace.xxl,
    gap: espace.md,
    backgroundColor: couleurs.fond,
  },
  centerTexte: { ...typo.legende, textAlign: 'center' },
  permissionCarte: { alignSelf: 'stretch', alignItems: 'center', padding: espace.xxl, gap: espace.md },
  permissionIcone: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: couleurs.orangeLueur,
    borderWidth: 1,
    borderColor: couleurs.orangePale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionIconeTexte: { fontSize: 28, color: couleurs.orange },
  permissionSurtitre: typo.surtitre,
  permissionMessage: { ...typo.corps, color: couleurs.texteSecondaire, textAlign: 'center', marginBottom: espace.sm },

  entete: { gap: espace.sm },
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: espace.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: espace.md,
    paddingVertical: 5,
    borderRadius: rayon.pilule,
  },
  headerBadgePoint: { width: 6, height: 6, borderRadius: 3, backgroundColor: couleurs.orangeVif },
  headerBadgeText: {
    color: couleurs.orangeClair,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  title: { ...typo.titre, fontSize: 22, lineHeight: 28, color: couleurs.texteInverse },

  cadreCamera: {
    flex: 1,
    minHeight: 320,
    borderRadius: rayon.xl,
    overflow: 'hidden',
    backgroundColor: couleurs.encreDouce,
    borderWidth: 1,
    borderColor: couleurs.encreBordure,
  },
  camera: { flex: 1 },
  voileRecherche: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    backgroundColor: couleurs.voile,
    alignItems: 'center',
    justifyContent: 'center',
  },

  messageCarte: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    backgroundColor: couleurs.encreDouce,
    borderWidth: 1,
    borderColor: couleurs.encreBordure,
    borderRadius: rayon.lg,
    paddingHorizontal: espace.lg,
    paddingVertical: espace.md + 2,
  },
  messagePoint: { width: 8, height: 8, borderRadius: 4, backgroundColor: couleurs.texteDesactive },
  messagePointActif: { backgroundColor: couleurs.orangeVif },
  message: { flex: 1, fontSize: 14, lineHeight: 20, color: couleurs.texteInverseDoux },
});
