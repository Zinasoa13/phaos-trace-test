import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

const LOGO = require('../../assets/logo/logo_phaos.png');

/** Durée minimale d'affichage, pour que l'animation soit vue en entier. */
const DUREE_MINIMALE_MS = 2200;

interface SplashAnimeeProps {
  /** L'application est prête (polices chargées, session vérifiée). */
  pret: boolean;
  /** Appelé une fois le fondu de sortie terminé. */
  onTerminee: () => void;
  /** Appelé dès que l'écran est affiché (pour masquer le splash natif). */
  onAffichee?: () => void;
}

/**
 * Écran d'ouverture animé : le logo PHAOS apparaît en douceur, le soleil
 * « respire », puis « COOKTRACE » glisse sous le logo avant un fondu de sortie.
 */
export function SplashAnimee({ pret, onTerminee, onAffichee }: SplashAnimeeProps) {
  const apparitionLogo = useRef(new Animated.Value(0)).current;
  const pulsation = useRef(new Animated.Value(0)).current;
  const apparitionTexte = useRef(new Animated.Value(0)).current;
  const progression = useRef(new Animated.Value(0)).current;
  const sortie = useRef(new Animated.Value(1)).current;
  const [dureeEcoulee, setDureeEcoulee] = useState(false);
  const sortieLancee = useRef(false);

  useEffect(() => {
    Animated.sequence([
      Animated.timing(apparitionLogo, {
        toValue: 1,
        duration: 900,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(apparitionTexte, {
        toValue: 1,
        duration: 650,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();

    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(pulsation, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulsation, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    boucle.start();

    Animated.timing(progression, {
      toValue: 1,
      duration: DUREE_MINIMALE_MS,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    }).start();

    const minuterie = setTimeout(() => setDureeEcoulee(true), DUREE_MINIMALE_MS);
    return () => {
      clearTimeout(minuterie);
      boucle.stop();
    };
  }, [apparitionLogo, apparitionTexte, progression, pulsation]);

  useEffect(() => {
    if (!pret || !dureeEcoulee || sortieLancee.current) return;
    sortieLancee.current = true;
    Animated.timing(sortie, {
      toValue: 0,
      duration: 450,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => onTerminee());
  }, [pret, dureeEcoulee, sortie, onTerminee]);

  const styleLogo = {
    opacity: apparitionLogo,
    transform: [
      {
        translateY: apparitionLogo.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }),
      },
      {
        scale: Animated.multiply(
          apparitionLogo.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }),
          pulsation.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }),
        ),
      },
    ],
  };

  const styleTexte = {
    opacity: apparitionTexte,
    transform: [
      {
        translateY: apparitionTexte.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }),
      },
    ],
  };

  const styleHalo = {
    opacity: Animated.multiply(
      apparitionLogo,
      pulsation.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.55] }),
    ),
    transform: [
      { scale: pulsation.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.15] }) },
    ],
  };

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.fond, { opacity: sortie }]}
      onLayout={onAffichee}
      accessibilityLabel="PHAOS COOKTRACE, chargement"
    >
      <View style={styles.centre}>
        <Animated.View style={[styles.halo, styleHalo]} />
        <Animated.Image source={LOGO} style={[styles.logo, styleLogo]} resizeMode="contain" />
        <Animated.View style={styleTexte}>
          <Text style={styles.titre}>
            COOK<Text style={styles.titreAccent}>TRACE</Text>
          </Text>
          <Text style={styles.sousTitre}>Traçabilité des foyers améliorés</Text>
        </Animated.View>
      </View>
      <View style={styles.piste}>
        <Animated.View
          style={[
            styles.barre,
            {
              transform: [
                {
                  translateX: progression.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-160, 0],
                  }),
                },
              ],
            },
          ]}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fond: {
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  centre: { alignItems: 'center', justifyContent: 'center' },
  halo: {
    position: 'absolute',
    top: -26,
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#FDE68A',
  },
  logo: { width: 220, height: 98 },
  titre: {
    marginTop: 18,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 6,
    color: '#111111',
    textAlign: 'center',
  },
  titreAccent: { color: '#F28C00' },
  sousTitre: {
    marginTop: 6,
    fontSize: 12,
    color: '#64748B',
    letterSpacing: 1,
    textAlign: 'center',
  },
  piste: {
    position: 'absolute',
    bottom: 80,
    width: 160,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  barre: { width: 160, height: 3, borderRadius: 2, backgroundColor: '#F28C00' },
});
