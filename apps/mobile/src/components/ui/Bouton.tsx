import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { CIBLE_TACTILE, couleurs, ombres, rayon } from '../../theme';

export type VarianteBouton = 'primaire' | 'sombre' | 'secondaire' | 'fantome' | 'danger';

interface BoutonProps {
  titre: string;
  onPress?: () => void;
  variante?: VarianteBouton;
  /** `compact` pour les actions secondaires dans une ligne ou une carte. */
  taille?: 'normal' | 'compact';
  chargement?: boolean;
  desactive?: boolean;
  /** Icône ou emoji placé avant le libellé. */
  icone?: ReactNode;
  pleineLargeur?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

const PALETTE: Record<VarianteBouton, { fond: string; texte: string; bordure: string }> = {
  primaire: { fond: couleurs.orange, texte: couleurs.texteInverse, bordure: couleurs.orange },
  sombre: { fond: couleurs.encre, texte: couleurs.texteInverse, bordure: couleurs.encre },
  secondaire: { fond: couleurs.surface, texte: couleurs.encre, bordure: couleurs.bordureForte },
  fantome: { fond: 'transparent', texte: couleurs.orange, bordure: 'transparent' },
  danger: { fond: couleurs.dangerFond, texte: couleurs.danger, bordure: couleurs.dangerBordure },
};

/**
 * Bouton d'action standard : cible tactile ≥ 48 dp, retour visuel à
 * l'appui, état de chargement qui conserve la largeur du bouton.
 */
export function Bouton({
  titre,
  onPress,
  variante = 'primaire',
  taille = 'normal',
  chargement = false,
  desactive = false,
  icone,
  pleineLargeur = false,
  accessibilityLabel,
  accessibilityHint,
  style,
}: BoutonProps) {
  const palette = PALETTE[variante];
  const inactif = desactive || chargement;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? titre}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactif, busy: chargement }}
      disabled={inactif}
      onPress={onPress}
      // La version compacte fait 40 dp : on élargit la zone tactile à 48 dp.
      hitSlop={taille === 'compact' ? 4 : undefined}
      style={({ pressed }) => [
        styles.base,
        taille === 'compact' ? styles.compact : styles.normal,
        { backgroundColor: palette.fond, borderColor: palette.bordure },
        variante === 'primaire' && !inactif && ombres.orange,
        variante === 'sombre' && !inactif && ombres.carte,
        pleineLargeur && styles.pleineLargeur,
        pressed && !inactif && styles.presse,
        inactif && styles.inactif,
        style,
      ]}
    >
      <View style={styles.contenu}>
        {chargement ? (
          <ActivityIndicator color={palette.texte} size="small" />
        ) : icone ? (
          <View style={styles.icone}>
            {typeof icone === 'string' ? (
              <Text style={[styles.iconeTexte, { color: palette.texte }]}>{icone}</Text>
            ) : (
              icone
            )}
          </View>
        ) : null}
        <Text
          numberOfLines={1}
          style={[
            styles.texte,
            taille === 'compact' && styles.texteCompact,
            { color: palette.texte },
          ]}
        >
          {titre}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: rayon.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  normal: { minHeight: 52, paddingHorizontal: 20 },
  compact: { minHeight: CIBLE_TACTILE - 8, paddingHorizontal: 14, borderRadius: rayon.sm + 2 },
  pleineLargeur: { alignSelf: 'stretch' },
  presse: { opacity: 0.88, transform: [{ scale: 0.985 }] },
  inactif: { opacity: 0.5 },
  contenu: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icone: { alignItems: 'center', justifyContent: 'center' },
  iconeTexte: { fontSize: 16 },
  texte: { fontSize: 15, fontWeight: '700', letterSpacing: 0.2 },
  texteCompact: { fontSize: 13 },
});

export default Bouton;
