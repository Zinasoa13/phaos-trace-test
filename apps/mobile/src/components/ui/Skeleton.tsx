import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { couleurs } from '../../theme';

/**
 * Skeleton screens : silhouettes grises pulsées affichées à la place des
 * listes pendant leur chargement depuis la base de données. Tous les blocs
 * d'un même groupe pulsent ensemble ; l'animation est coupée quand
 * « Réduire les animations » est activé sur l'appareil.
 */

const COULEUR_BLOC = couleurs.bordure;
const DUREE_DEMI_CYCLE_MS = 750;

const ContextePulsation = createContext<Animated.Value | null>(null);

function usePulsation(): Animated.Value {
  const valeur = useRef(new Animated.Value(1)).current;
  const [reduireAnimations, setReduireAnimations] = useState(false);

  useEffect(() => {
    let actif = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduit) => {
      if (actif) setReduireAnimations(reduit);
    });
    const abonnement = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduireAnimations,
    );
    return () => {
      actif = false;
      abonnement.remove();
    };
  }, []);

  useEffect(() => {
    if (reduireAnimations) {
      valeur.setValue(0.7);
      return undefined;
    }
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(valeur, {
          toValue: 0.45,
          duration: DUREE_DEMI_CYCLE_MS,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(valeur, {
          toValue: 1,
          duration: DUREE_DEMI_CYCLE_MS,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    boucle.start();
    return () => boucle.stop();
  }, [reduireAnimations, valeur]);

  return valeur;
}

/** Regroupe des blocs pour qu'ils pulsent en même temps ; annoncé comme « chargement ». */
export function SkeletonGroupe({
  children,
  libelle = 'Chargement en cours',
  style,
}: {
  children: React.ReactNode;
  libelle?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const pulsation = usePulsation();
  return (
    <ContextePulsation.Provider value={pulsation}>
      <View
        style={style}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={libelle}
        accessibilityState={{ busy: true }}
      >
        {children}
      </View>
    </ContextePulsation.Provider>
  );
}

function BlocAutonome(props: BlocProps) {
  const pulsation = usePulsation();
  return <BlocAnime {...props} pulsation={pulsation} />;
}

interface BlocProps {
  largeur?: DimensionValue;
  hauteur?: number;
  rayon?: number;
  style?: StyleProp<ViewStyle>;
}

function BlocAnime({
  largeur = '100%',
  hauteur = 12,
  rayon = 6,
  style,
  pulsation,
}: BlocProps & { pulsation: Animated.Value }) {
  return (
    <Animated.View
      style={[
        { width: largeur, height: hauteur, borderRadius: rayon, backgroundColor: COULEUR_BLOC, opacity: pulsation },
        style,
      ]}
    />
  );
}

/** Bloc gris pulsé (ligne de texte, avatar, bouton…). */
export function Skeleton(props: BlocProps) {
  const pulsation = useContext(ContextePulsation);
  return pulsation ? <BlocAnime {...props} pulsation={pulsation} /> : <BlocAutonome {...props} />;
}

/** Liste de cartes (titre + 1 ou 2 lignes) : ménages, acheteurs, revendeurs, produits… */
export function SkeletonListe({
  lignes = 4,
  sousLignes = 2,
  avatar = false,
  libelle,
}: {
  lignes?: number;
  sousLignes?: number;
  avatar?: boolean;
  libelle?: string;
}) {
  return (
    <SkeletonGroupe libelle={libelle} style={styles.liste}>
      {Array.from({ length: lignes }, (_, i) => (
        <View key={i} style={styles.carte}>
          {avatar ? <Skeleton largeur={36} hauteur={36} rayon={18} /> : null}
          <View style={styles.carteTexte}>
            <Skeleton largeur={i % 2 === 0 ? '70%' : '55%'} hauteur={14} />
            {Array.from({ length: sousLignes }, (__, j) => (
              <Skeleton key={j} largeur={j === 0 ? '90%' : '40%'} hauteur={10} />
            ))}
          </View>
        </View>
      ))}
    </SkeletonGroupe>
  );
}

/** Rangée de puces (choix d'entreprise, d'entrepôt…). */
export function SkeletonPuces({ nombre = 4, libelle }: { nombre?: number; libelle?: string }) {
  return (
    <SkeletonGroupe libelle={libelle} style={styles.puces}>
      {Array.from({ length: nombre }, (_, i) => (
        <Skeleton key={i} largeur={70 + ((i * 23) % 50)} hauteur={32} rayon={16} />
      ))}
    </SkeletonGroupe>
  );
}

/** Chronologie de mouvements (point + date + libellé). */
export function SkeletonChronologie({ etapes = 4, libelle }: { etapes?: number; libelle?: string }) {
  return (
    <SkeletonGroupe libelle={libelle} style={styles.liste}>
      {Array.from({ length: etapes }, (_, i) => (
        <View key={i} style={styles.etape}>
          <Skeleton largeur={14} hauteur={14} rayon={7} />
          <View style={styles.carteTexte}>
            <Skeleton largeur="35%" hauteur={10} />
            <Skeleton largeur={i % 2 === 0 ? '80%' : '65%'} hauteur={13} />
          </View>
        </View>
      ))}
    </SkeletonGroupe>
  );
}

/** Fiche détaillée (en-tête + paires libellé / valeur). */
export function SkeletonFiche({ champs = 6, libelle }: { champs?: number; libelle?: string }) {
  return (
    <SkeletonGroupe libelle={libelle} style={styles.fiche}>
      <Skeleton largeur="60%" hauteur={22} />
      <Skeleton largeur="35%" hauteur={12} />
      <View style={styles.separateur} />
      {Array.from({ length: champs }, (_, i) => (
        <View key={i} style={styles.paire}>
          <Skeleton largeur="30%" hauteur={11} />
          <Skeleton largeur={i % 3 === 0 ? '45%' : '35%'} hauteur={11} />
        </View>
      ))}
    </SkeletonGroupe>
  );
}

const styles = StyleSheet.create({
  liste: { gap: 8 },
  carte: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#EEF2F7',
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#FFFFFF',
  },
  carteTexte: { flex: 1, gap: 7 },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  etape: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 4 },
  fiche: { gap: 10, padding: 16 },
  separateur: { height: 1, backgroundColor: '#EEF2F7', marginVertical: 4 },
  paire: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
});
