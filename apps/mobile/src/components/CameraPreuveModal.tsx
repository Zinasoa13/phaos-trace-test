import React, { useCallback, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  Image,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bouton } from './ui/Bouton';
import { CIBLE_TACTILE, couleurs, espace, ombres, rayon, typo } from '../theme';
import { CadreVisee } from './ui/CadreVisee';
import { recadrerSurVisee } from '../utils/imageCompression';
import type { Rectangle, Taille } from '../utils/recadrageVisee';

export interface PhotoPreuveItem {
  id: string;
  uri: string;
  type_mime: string;
  date_capture: string;
  width?: number;
  height?: number;
}

interface CameraPreuveModalProps {
  visible: boolean;
  photos: PhotoPreuveItem[];
  onChangePhotos: (photos: PhotoPreuveItem[]) => void;
  onClose: () => void;
}

export const CameraPreuveModal: React.FC<CameraPreuveModalProps> = ({
  visible,
  photos,
  onChangePhotos,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [captureEnCours, setCaptureEnCours] = useState(false);
  const [photoEnApercu, setPhotoEnApercu] = useState<PhotoPreuveItem | null>(null);
  // Géométrie de l'aperçu et du cadre de visée, pour recadrer la photo.
  const tailleApercu = useRef<Taille | null>(null);
  const decalageZoneVisee = useRef(0);
  const fenetreVisee = useRef<Rectangle | null>(null);
  const memoriserFenetre = useCallback((fenetre: Rectangle) => {
    fenetreVisee.current = fenetre;
  }, []);

  const prendrePhoto = async () => {
    if (!cameraRef.current || captureEnCours) return;

    try {
      setCaptureEnCours(true);
      const cliché = await cameraRef.current.takePictureAsync({
        quality: 0.8,
        skipProcessing: false,
      });

      if (cliché?.uri) {
        let nouvellePhoto: PhotoPreuveItem = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          uri: cliché.uri,
          type_mime: 'image/jpeg',
          date_capture: new Date().toISOString(),
          width: cliché.width,
          height: cliché.height,
        };
        // Ne garder que ce qui était dans le cadre de visée.
        const vue = tailleApercu.current;
        const fenetre = fenetreVisee.current;
        if (vue && fenetre) {
          try {
            nouvellePhoto = await recadrerSurVisee(nouvellePhoto, vue, {
              ...fenetre,
              y: fenetre.y + decalageZoneVisee.current,
            });
          } catch {
            // Recadrage impossible : on conserve la photo entière plutôt que de perdre la preuve.
          }
        }
        onChangePhotos([...photos, nouvellePhoto]);
        setPhotoEnApercu(nouvellePhoto);
      }
    } catch {
      Alert.alert(
        'Erreur caméra',
        'Impossible de capturer la photo. Veuillez réessayer.',
      );
    } finally {
      setCaptureEnCours(false);
    }
  };

  const supprimerPhoto = (id: string) => {
    onChangePhotos(photos.filter((p) => p.id !== id));
    if (photoEnApercu?.id === id) {
      setPhotoEnApercu(null);
    }
  };

  const reprendrePhoto = (id: string) => {
    supprimerPhoto(id);
    setPhotoEnApercu(null);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        {/* En-tête */}
        <View style={[styles.header, { paddingTop: Math.max(insets.top, espace.lg) + espace.sm }]}>
          <View style={styles.headerTextes}>
            <Text style={styles.headerSurtitre}>Caméra</Text>
            <Text accessibilityRole="header" style={styles.headerTitle} numberOfLines={1}>
              Preuves Visuelles ({photos.length})
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Terminer et fermer la caméra"
            onPress={onClose}
            hitSlop={8}
            style={({ pressed }) => [styles.closeBtn, pressed && styles.presse]}
          >
            <Text style={styles.closeBtnText}>Terminer</Text>
          </Pressable>
        </View>

        {/* Zone caméra ou aperçu plein cadre */}
        {photoEnApercu ? (
          <View style={styles.previewZone}>
            <Image
              source={{ uri: photoEnApercu.uri }}
              style={styles.fullPreviewImage}
              resizeMode="contain"
              accessibilityLabel="Aperçu du cliché"
            />
            <View style={styles.previewActions}>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.actionBtn, styles.retakeBtn, pressed && styles.presse]}
                onPress={() => reprendrePhoto(photoEnApercu.id)}
              >
                <Text style={styles.actionBtnText}>Reprendre</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.actionBtn, styles.deleteBtn, pressed && styles.presse]}
                onPress={() => supprimerPhoto(photoEnApercu.id)}
              >
                <Text style={[styles.actionBtnText, styles.deleteBtnText]}>Supprimer</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.actionBtn, styles.keepBtn, pressed && styles.presse]}
                onPress={() => setPhotoEnApercu(null)}
              >
                <Text style={styles.actionBtnText}>Conserver</Text>
              </Pressable>
            </View>
          </View>
        ) : !permission ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={couleurs.orangeClair} />
          </View>
        ) : !permission.granted ? (
          <View style={styles.centered}>
            <View style={styles.permissionIcone}>
              <Text style={styles.permissionIconeTexte}>📷</Text>
            </View>
            <Text style={styles.permissionText}>
              L’accès à la caméra est requis pour photographier les colis et
              étiquettes.
            </Text>
            <Bouton titre="Autoriser la caméra" onPress={requestPermission} />
          </View>
        ) : (
          <View
            style={styles.cameraContainer}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              tailleApercu.current = { largeur: width, hauteur: height };
            }}
          >
            <CameraView
              ref={cameraRef}
              style={styles.camera}
              facing="back"
            />
            {/* Cadre de composition : montre la zone photographiée avant la capture. */}
            <View
              style={styles.zoneVisee}
              onLayout={(e) => {
                decalageZoneVisee.current = e.nativeEvent.layout.y;
              }}
            >
              <CadreVisee
                mode="photo"
                consigne="Seule la zone encadrée sera conservée"
                onFenetre={memoriserFenetre}
              />
            </View>
            <View style={styles.shutterBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Prendre la photo"
                accessibilityState={{ disabled: captureEnCours, busy: captureEnCours }}
                style={({ pressed }) => [
                  styles.shutterButton,
                  captureEnCours && styles.shutterButtonActif,
                  pressed && styles.shutterPresse,
                ]}
                onPress={prendrePhoto}
                disabled={captureEnCours}
              >
                {captureEnCours ? (
                  <ActivityIndicator color={couleurs.encre} />
                ) : (
                  <View style={styles.shutterInner} />
                )}
              </Pressable>
            </View>
          </View>
        )}

        {/* Vignettes des clichés capturés */}
        <View style={[styles.thumbsSection, { paddingBottom: espace.md + insets.bottom }]}>
          <Text style={styles.thumbsLabel}>
            Clichés enregistrés (minimum 1 requis)
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.thumbsListe}
          >
            {photos.length === 0 && (
              <View style={styles.thumbVide}>
                <Text style={styles.thumbVideTexte}>＋</Text>
              </View>
            )}
            {photos.map((photo, index) => (
              <View key={photo.id} style={styles.thumbCard}>
                <Pressable
                  accessibilityRole="imagebutton"
                  accessibilityLabel={`Afficher le cliché ${index + 1}`}
                  onPress={() => setPhotoEnApercu(photo)}
                  style={({ pressed }) => pressed && styles.presse}
                >
                  <Image
                    source={{ uri: photo.uri }}
                    style={styles.thumbImage}
                  />
                </Pressable>
                <View style={styles.thumbFooter}>
                  <Text style={styles.thumbIndex}>#{index + 1}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Supprimer le cliché ${index + 1}`}
                    hitSlop={12}
                    onPress={() => supprimerPhoto(photo.id)}
                  >
                    <Text style={styles.thumbDeleteText}>Suppr.</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const VERRE = 'rgba(255,255,255,0.08)';
const VERRE_BORDURE = 'rgba(255,255,255,0.16)';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: couleurs.encre,
  },
  header: {
    paddingHorizontal: espace.lg,
    paddingBottom: espace.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espace.md,
    backgroundColor: couleurs.encre,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: couleurs.encreBordure,
  },
  headerTextes: { flex: 1, gap: 2 },
  headerSurtitre: {
    ...typo.surtitre,
    color: couleurs.orangeClair,
  },
  headerTitle: {
    color: couleurs.texteInverse,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  closeBtn: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: espace.lg,
    borderRadius: rayon.pilule,
    backgroundColor: VERRE,
    borderWidth: 1,
    borderColor: VERRE_BORDURE,
  },
  closeBtnText: {
    color: couleurs.texteInverse,
    fontWeight: '700',
    fontSize: 13,
    letterSpacing: 0.2,
  },
  presse: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: espace.xxl,
    gap: espace.lg,
  },
  permissionIcone: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(234, 88, 12, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(234, 88, 12, 0.4)',
  },
  permissionIconeTexte: { fontSize: 26 },
  permissionText: {
    color: couleurs.texteInverseDoux,
    textAlign: 'center',
    fontSize: 15,
    lineHeight: 22,
    maxWidth: 320,
  },
  cameraContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  camera: {
    ...StyleSheet.absoluteFill,
  },
  zoneVisee: { flex: 1 },
  shutterBar: {
    alignItems: 'center',
    paddingVertical: espace.xl,
    backgroundColor: couleurs.voile,
  },
  shutterButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: couleurs.texteInverse,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  shutterButtonActif: { borderColor: couleurs.orange },
  shutterPresse: { transform: [{ scale: 0.94 }] },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: couleurs.texteInverse,
  },
  previewZone: {
    flex: 1,
    justifyContent: 'space-between',
    padding: espace.md,
  },
  fullPreviewImage: {
    flex: 1,
    width: '100%',
    borderRadius: rayon.lg,
  },
  previewActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: espace.md,
    gap: espace.sm,
  },
  actionBtn: {
    flex: 1,
    minHeight: CIBLE_TACTILE,
    paddingHorizontal: espace.sm,
    borderRadius: rayon.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  retakeBtn: {
    backgroundColor: VERRE,
    borderColor: VERRE_BORDURE,
  },
  deleteBtn: {
    backgroundColor: 'rgba(220, 38, 38, 0.14)',
    borderColor: 'rgba(248, 113, 113, 0.5)',
  },
  deleteBtnText: { color: couleurs.dangerBordure },
  keepBtn: {
    backgroundColor: couleurs.orange,
    borderColor: couleurs.orange,
    ...ombres.orange,
  },
  actionBtnText: {
    color: couleurs.texteInverse,
    fontWeight: '700',
    fontSize: 14,
    letterSpacing: 0.2,
  },
  thumbsSection: {
    backgroundColor: couleurs.encreDouce,
    paddingTop: espace.md,
    paddingHorizontal: espace.md,
    borderTopLeftRadius: rayon.xl,
    borderTopRightRadius: rayon.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: couleurs.encreBordure,
  },
  thumbsLabel: {
    ...typo.surtitre,
    color: couleurs.texteInverseDoux,
    marginBottom: espace.sm + 2,
  },
  thumbsListe: { gap: espace.sm + 2 },
  thumbVide: {
    width: 88,
    height: 92,
    borderRadius: rayon.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: couleurs.encreBordure,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbVideTexte: { color: couleurs.texteDesactive, fontSize: 22 },
  thumbCard: {
    width: 88,
    backgroundColor: couleurs.encre,
    borderRadius: rayon.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: couleurs.encreBordure,
  },
  thumbImage: {
    width: 88,
    height: 66,
  },
  thumbFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: espace.sm,
    paddingVertical: espace.xs + 1,
  },
  thumbIndex: {
    color: couleurs.texteDesactive,
    fontSize: 11,
    fontWeight: '600',
  },
  thumbDeleteText: {
    color: couleurs.dangerBordure,
    fontSize: 11,
    fontWeight: '700',
  },
});
