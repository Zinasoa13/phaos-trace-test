import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import { couleurs, rayon } from '../../theme';

/**
 * Cadre de visée (viewfinder / réticule) superposé à un aperçu caméra.
 *
 * - `qr` : fenêtre carrée centrée, extérieur assombri, coins orange qui
 *   « respirent » et ligne de balayage qui parcourt la fenêtre.
 * - `photo` : grand cadre de composition (marges fixes) avec repères des
 *   tiers, pour montrer ce qui sera photographié avant la capture.
 *
 * L'état `detecte` passe les coins au vert et fige l'animation (QR lu,
 * vérification en cours). Le cadre n'intercepte aucune touche et les
 * animations sont coupées quand « Réduire les animations » est activé.
 *
 * À placer dans un conteneur positionné (le cadre remplit son parent).
 */

export type ModeVisee = 'qr' | 'photo';
export type EtatVisee = 'recherche' | 'detecte';

interface CadreViseeProps {
  mode?: ModeVisee;
  etat?: EtatVisee;
  /** Consigne affichée sous la fenêtre ; `null` pour la masquer. */
  consigne?: string | null;
  /**
   * Position de la fenêtre dans le cadre (même repère que le parent),
   * transmise à chaque changement de taille : sert à recadrer la photo.
   */
  onFenetre?: (fenetre: { x: number; y: number; largeur: number; hauteur: number }) => void;
}

const CONSIGNES: Record<ModeVisee, string> = {
  qr: 'Placez le QR code dans le cadre',
  photo: 'Cadrez le colis ou l’étiquette',
};

const TAILLE_COIN = 30;
const EPAISSEUR_COIN = 4;
const MARGE_PHOTO = 24;
const HAUTEUR_FAISCEAU = 36;

function useReduireAnimations(): boolean {
  const [reduire, setReduire] = useState(false);
  useEffect(() => {
    let actif = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((valeur) => {
      if (actif) setReduire(valeur);
    });
    const abonnement = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduire);
    return () => {
      actif = false;
      abonnement.remove();
    };
  }, []);
  return reduire;
}

export function CadreVisee({ mode = 'qr', etat = 'recherche', consigne, onFenetre }: CadreViseeProps) {
  const [zone, setZone] = useState<{ largeur: number; hauteur: number } | null>(null);
  const reduireAnimations = useReduireAnimations();
  const respiration = useRef(new Animated.Value(0)).current;
  const balayage = useRef(new Animated.Value(0)).current;

  const animer = etat === 'recherche' && !reduireAnimations;

  // Fenêtre : carré centré (QR) ou cadre à marges fixes (photo).
  let fenetre: { largeur: number; hauteur: number } | null = null;
  if (zone) {
    if (mode === 'qr') {
      const cote = Math.min(280, Math.round(Math.min(zone.largeur, zone.hauteur) * 0.68));
      fenetre = { largeur: cote, hauteur: cote };
    } else {
      fenetre = {
        largeur: Math.max(0, zone.largeur - MARGE_PHOTO * 2),
        hauteur: Math.max(0, zone.hauteur - MARGE_PHOTO * 2 - 28),
      };
    }
  }

  // La fenêtre est centrée : les bandes du masque se partagent l'espace restant.
  const fenetreX = zone && fenetre ? (zone.largeur - fenetre.largeur) / 2 : 0;
  const fenetreY = zone && fenetre ? (zone.hauteur - fenetre.hauteur) / 2 : 0;
  const fenetreLargeur = fenetre?.largeur ?? 0;
  const fenetreHauteur = fenetre?.hauteur ?? 0;
  useEffect(() => {
    if (fenetreLargeur > 0 && fenetreHauteur > 0) {
      onFenetre?.({ x: fenetreX, y: fenetreY, largeur: fenetreLargeur, hauteur: fenetreHauteur });
    }
  }, [fenetreX, fenetreY, fenetreLargeur, fenetreHauteur, onFenetre]);

  useEffect(() => {
    if (!animer) {
      respiration.setValue(0);
      return undefined;
    }
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(respiration, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(respiration, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    boucle.start();
    return () => boucle.stop();
  }, [animer, respiration]);

  useEffect(() => {
    if (!animer || mode !== 'qr') {
      balayage.setValue(0);
      return undefined;
    }
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(balayage, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(balayage, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    boucle.start();
    return () => boucle.stop();
  }, [animer, mode, balayage]);

  function mesurer(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setZone((precedente) =>
      precedente && precedente.largeur === width && precedente.hauteur === height
        ? precedente
        : { largeur: width, hauteur: height },
    );
  }

  const couleurCoins = etat === 'detecte' ? couleurs.succesVif : couleurs.orangeVif;
  const voile = mode === 'qr' ? 'rgba(15, 23, 42, 0.58)' : 'rgba(15, 23, 42, 0.32)';
  const texteConsigne =
    consigne === null ? null : etat === 'detecte' ? 'QR code détecté' : consigne ?? CONSIGNES[mode];

  const echelle = respiration.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] });
  const opaciteCoins = respiration.interpolate({ inputRange: [0, 1], outputRange: [1, 0.75] });
  const translationFaisceau = fenetre
    ? balayage.interpolate({
        inputRange: [0, 1],
        outputRange: [0, Math.max(0, fenetre.hauteur - HAUTEUR_FAISCEAU)],
      })
    : 0;

  return (
    <View
      style={styles.remplir}
      pointerEvents="none"
      onLayout={mesurer}
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        mode === 'qr'
          ? etat === 'detecte'
            ? 'QR code détecté, vérification en cours'
            : 'Cadre de visée : placez le QR code dans le carré'
          : 'Cadre de visée : la zone encadrée sera photographiée'
      }
    >
      {zone && fenetre ? (
        <>
          {/* Masque : quatre bandes assombries autour de la fenêtre. */}
          <View style={[styles.bande, { backgroundColor: voile }]} />
          <View style={{ flexDirection: 'row', height: fenetre.hauteur }}>
            <View style={[styles.bande, { backgroundColor: voile }]} />
            <View style={{ width: fenetre.largeur, height: fenetre.hauteur }}>
              {mode === 'photo' ? (
                <>
                  {/* Repères des tiers pour la composition. */}
                  <View style={[styles.tiersV, { left: '33.33%' }]} />
                  <View style={[styles.tiersV, { left: '66.66%' }]} />
                  <View style={[styles.tiersH, { top: '33.33%' }]} />
                  <View style={[styles.tiersH, { top: '66.66%' }]} />
                </>
              ) : null}

              {mode === 'qr' && animer ? (
                <Animated.View
                  style={[
                    styles.faisceau,
                    { transform: [{ translateY: translationFaisceau }] },
                  ]}
                >
                  <View style={styles.faisceauTraine} />
                  <View style={styles.faisceauLigne} />
                </Animated.View>
              ) : null}

              <Animated.View
                style={[
                  styles.remplir,
                  { opacity: opaciteCoins, transform: [{ scale: echelle }] },
                ]}
              >
                <View style={[styles.coin, styles.coinHG, { borderColor: couleurCoins }]} />
                <View style={[styles.coin, styles.coinHD, { borderColor: couleurCoins }]} />
                <View style={[styles.coin, styles.coinBG, { borderColor: couleurCoins }]} />
                <View style={[styles.coin, styles.coinBD, { borderColor: couleurCoins }]} />
              </Animated.View>
            </View>
            <View style={[styles.bande, { backgroundColor: voile }]} />
          </View>
          <View style={[styles.bande, styles.bandeBas, { backgroundColor: voile }]}>
            {texteConsigne ? (
              <View
                style={[styles.consigne, etat === 'detecte' && styles.consigneDetectee]}
              >
                <View
                  style={[
                    styles.consignePoint,
                    { backgroundColor: couleurCoins },
                  ]}
                />
                <Text style={styles.consigneTexte} numberOfLines={1}>
                  {texteConsigne}
                </Text>
              </View>
            ) : null}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  remplir: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  bande: { flex: 1 },
  bandeBas: { alignItems: 'center', justifyContent: 'flex-start', paddingTop: 12 },

  coin: { position: 'absolute', width: TAILLE_COIN, height: TAILLE_COIN },
  coinHG: {
    top: 0,
    left: 0,
    borderTopWidth: EPAISSEUR_COIN,
    borderLeftWidth: EPAISSEUR_COIN,
    borderTopLeftRadius: rayon.md,
  },
  coinHD: {
    top: 0,
    right: 0,
    borderTopWidth: EPAISSEUR_COIN,
    borderRightWidth: EPAISSEUR_COIN,
    borderTopRightRadius: rayon.md,
  },
  coinBG: {
    bottom: 0,
    left: 0,
    borderBottomWidth: EPAISSEUR_COIN,
    borderLeftWidth: EPAISSEUR_COIN,
    borderBottomLeftRadius: rayon.md,
  },
  coinBD: {
    bottom: 0,
    right: 0,
    borderBottomWidth: EPAISSEUR_COIN,
    borderRightWidth: EPAISSEUR_COIN,
    borderBottomRightRadius: rayon.md,
  },

  faisceau: {
    position: 'absolute',
    top: 0,
    left: 10,
    right: 10,
    height: HAUTEUR_FAISCEAU,
    justifyContent: 'flex-end',
  },
  faisceauTraine: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(249, 115, 22, 0.12)',
    borderRadius: 2,
  },
  faisceauLigne: {
    height: 2,
    borderRadius: 1,
    backgroundColor: couleurs.orangeVif,
    shadowColor: couleurs.orangeVif,
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    elevation: 2,
  },

  tiersV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  tiersH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },

  consigne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '90%',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: rayon.pilule,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  consigneDetectee: { borderColor: 'rgba(34, 197, 94, 0.5)' },
  consignePoint: { width: 7, height: 7, borderRadius: 4 },
  consigneTexte: { color: couleurs.texteInverse, fontSize: 12.5, fontWeight: '600' },
});

export default CadreVisee;
