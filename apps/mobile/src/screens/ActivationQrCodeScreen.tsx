import { useState } from 'react';
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { activerQrPhysique } from '../services/qr-codes.api';
import { extraireNumeroSerieDuQr } from '../services/qr-payload';
import { BoutonDeconnexion } from '../components/BoutonDeconnexion';
import { useAuthStore } from '../store/auth.store';
import { Bouton } from '../components/ui/Bouton';
import { Carte, ChampTexte } from '../components/ui/Elements';
import { couleurs, espace, rayon, typo } from '../theme';
import { CadreVisee } from '../components/ui/CadreVisee';

export default function ActivationQrCodeScreen() {
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [scanOuvert, setScanOuvert] = useState(false);
  const [qrCode, setQrCode] = useState('');
  const [produitId, setProduitId] = useState('');
  const [numeroSerie, setNumeroSerie] = useState('');
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [enCours, setEnCours] = useState(false);

  async function prendrePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission requise', 'Autorisez la caméra pour prendre la preuve photographique.');
      return;
    }
    const resultat = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (!resultat.canceled) setPhoto(resultat.assets[0]);
  }

  async function soumettre() {
    if ((!qrCode.trim() && !produitId.trim()) || !numeroSerie.trim() || !photo) {
      Alert.alert(
        'Informations obligatoires',
        'Renseignez le QR ou le produit, le numéro de série et prenez une photo.',
      );
      return;
    }

    setEnCours(true);
    try {
      await activerQrPhysique({
        qrCode: qrCode.trim() || undefined,
        produitId: produitId.trim() || undefined,
        numeroSerie: numeroSerie.trim(),
        photoUri: photo.uri,
        photoName: photo.fileName || 'activation-qr.jpg',
        photoType: photo.mimeType || 'image/jpeg',
      });
      Alert.alert('Activation réussie', 'Le QR est actif et le produit est en stock.');
      setQrCode('');
      setProduitId('');
      setNumeroSerie('');
      setPhoto(null);
    } catch (error) {
      // Un 401 a déjà vidé la session : la garde globale redirige vers
      // l'écran de connexion, inutile d'afficher une alerte par-dessus.
      if (!useAuthStore.getState().isAuthenticated) return;
      Alert.alert(
        'Échec de l’activation',
        error instanceof Error ? error.message : 'Erreur inconnue.',
      );
    } finally {
      setEnCours(false);
    }
  }

  return (
    <ScrollView
      style={styles.ecran}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.entete}>
        <View style={styles.enteteTextes}>
          <Text style={styles.surtitre}>Traçabilité</Text>
          <Text accessibilityRole="header" style={styles.title}>Activation QR code</Text>
        </View>
        <BoutonDeconnexion compact />
      </View>
      <Text style={styles.subtitle}>
        Cadrez le QR collé sur le produit, vérifiez le numéro de série puis ajoutez une photo.
      </Text>

      {/* 1. Lecture du QR */}
      <Carte>
        <View style={styles.etape}>
          <View style={styles.etapeNumero}><Text style={styles.etapeNumeroTexte}>1</Text></View>
          <Text style={styles.etapeTitre}>QR code du produit</Text>
        </View>
        {scanOuvert ? (
          <View style={styles.scanContainer}>
            <View style={styles.cadreCamera}>
              <CameraView
                style={styles.camera}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={({ data }) => {
                  const code = data.trim();
                  setQrCode(code);
                  const numero = extraireNumeroSerieDuQr(code);
                  if (numero) setNumeroSerie(numero);
                  setScanOuvert(false);
                }}
              />
              <CadreVisee mode="qr" />
            </View>
            <Bouton
              titre="Fermer le scanner"
              variante="secondaire"
              pleineLargeur
              onPress={() => setScanOuvert(false)}
            />
          </View>
        ) : (
          <Bouton
            titre="Scanner le QR code"
            variante="sombre"
            icone="▦"
            pleineLargeur
            onPress={async () => {
              if (!cameraPermission?.granted) {
                await requestCameraPermission();
              } else {
                setScanOuvert(true);
              }
            }}
          />
        )}
      </Carte>

      {/* 2. Identification */}
      <Carte>
        <View style={styles.etape}>
          <View style={styles.etapeNumero}><Text style={styles.etapeNumeroTexte}>2</Text></View>
          <Text style={styles.etapeTitre}>Identification</Text>
        </View>
        <ChampTexte
          libelle="Code QR"
          value={qrCode}
          onChangeText={setQrCode}
          placeholder="Code QR"
          autoCorrect={false}
        />
        <ChampTexte
          libelle="Identifiant produit (facultatif)"
          value={produitId}
          onChangeText={setProduitId}
          placeholder="Identifiant produit (facultatif)"
          autoCorrect={false}
        />
        <ChampTexte
          libelle="Numéro de série"
          obligatoire
          value={numeroSerie}
          onChangeText={setNumeroSerie}
          placeholder="Numéro de série"
          autoCapitalize="characters"
          autoCorrect={false}
        />
      </Carte>

      {/* 3. Preuve photographique */}
      <Carte>
        <View style={styles.etape}>
          <View style={[styles.etapeNumero, photo && styles.etapeNumeroFait]}>
            <Text style={styles.etapeNumeroTexte}>{photo ? '✓' : '3'}</Text>
          </View>
          <Text style={styles.etapeTitre}>Preuve photographique</Text>
        </View>
        {photo && (
          <Image
            source={{ uri: photo.uri }}
            style={styles.preview}
            resizeMode="cover"
            accessibilityLabel="Aperçu de la photo du produit"
          />
        )}
        <Bouton
          titre={photo ? 'Changer la photo' : 'Prendre la photo du produit'}
          variante="secondaire"
          icone="◉"
          pleineLargeur
          onPress={prendrePhoto}
        />
      </Carte>

      <Bouton
        titre={enCours ? 'Activation en cours...' : 'Activer le QR code'}
        chargement={enCours}
        pleineLargeur
        onPress={() => void soumettre()}
        style={styles.soumettre}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: couleurs.fond },
  container: { padding: espace.lg, paddingBottom: espace.xxxl, gap: espace.lg, flexGrow: 1 },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espace.md,
  },
  enteteTextes: { flex: 1, gap: espace.xs },
  surtitre: typo.surtitre,
  title: typo.affiche,
  subtitle: { ...typo.corps, fontSize: 14, lineHeight: 21, color: couleurs.texteSecondaire, marginTop: -espace.xs },
  etape: { flexDirection: 'row', alignItems: 'center', gap: espace.md },
  etapeNumero: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: couleurs.encre,
    alignItems: 'center',
    justifyContent: 'center',
  },
  etapeNumeroFait: { backgroundColor: couleurs.succes },
  etapeNumeroTexte: { color: couleurs.texteInverse, fontSize: 13, fontWeight: '800' },
  etapeTitre: typo.sousTitre,
  scanContainer: { gap: espace.md },
  cadreCamera: {
    height: 280,
    borderRadius: rayon.lg,
    overflow: 'hidden',
    backgroundColor: couleurs.encre,
  },
  camera: { flex: 1 },
  preview: {
    width: '100%',
    height: 220,
    borderRadius: rayon.md,
    backgroundColor: couleurs.surfaceDouce,
  },
  soumettre: { marginTop: espace.xs },
});
