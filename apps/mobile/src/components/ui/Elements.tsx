import { useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import {
  CIBLE_TACTILE,
  couleurs,
  espace,
  ombres,
  rayon,
  tons,
  typo,
  type Ton,
} from '../../theme';

/* ------------------------------------------------------------------ */
/* Carte                                                               */
/* ------------------------------------------------------------------ */

interface CarteProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Liseré coloré à gauche pour signaler une catégorie ou un état. */
  accent?: string;
  /** `plate` : sans ombre, pour les cartes imbriquées. */
  plate?: boolean;
}

export function Carte({ children, style, accent, plate = false }: CarteProps) {
  return (
    <View
      style={[
        styles.carte,
        !plate && ombres.carte,
        plate && styles.cartePlate,
        accent ? { borderLeftWidth: 4, borderLeftColor: accent } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* En-tête de section                                                  */
/* ------------------------------------------------------------------ */

interface EnTeteSectionProps {
  titre: string;
  surtitre?: string;
  description?: string;
  action?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function EnTeteSection({ titre, surtitre, description, action, style }: EnTeteSectionProps) {
  return (
    <View style={[styles.enTete, style]}>
      <View style={styles.enTeteTextes}>
        {surtitre ? <Text style={typo.surtitre}>{surtitre}</Text> : null}
        <Text accessibilityRole="header" style={typo.titre}>
          {titre}
        </Text>
        {description ? <Text style={styles.enTeteDescription}>{description}</Text> : null}
      </View>
      {action}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Pastille (badge de statut)                                          */
/* ------------------------------------------------------------------ */

interface PastilleProps {
  libelle: string;
  ton?: Ton;
  style?: StyleProp<ViewStyle>;
}

export function Pastille({ libelle, ton = 'neutre', style }: PastilleProps) {
  const t = tons[ton];
  return (
    <View style={[styles.pastille, { backgroundColor: t.fond, borderColor: t.bordure }, style]}>
      <View style={[styles.pastillePoint, { backgroundColor: t.texte }]} />
      <Text style={[styles.pastilleTexte, { color: t.texte }]} numberOfLines={1}>
        {libelle}
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Bandeau de message (erreur, succès, information)                    */
/* ------------------------------------------------------------------ */

interface BandeauProps {
  message: string;
  ton?: Ton;
  titre?: string;
  style?: StyleProp<ViewStyle>;
}

const ICONES_TON: Record<Ton, string> = {
  neutre: 'ℹ︎',
  marque: '★',
  succes: '✓',
  alerte: '!',
  danger: '!',
  info: 'i',
};

export function Bandeau({ message, ton = 'info', titre, style }: BandeauProps) {
  const t = tons[ton];
  return (
    <View
      accessibilityRole={ton === 'danger' ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
      style={[styles.bandeau, { backgroundColor: t.fond, borderColor: t.bordure }, style]}
    >
      <View style={[styles.bandeauIcone, { backgroundColor: t.texte }]}>
        <Text style={styles.bandeauIconeTexte}>{ICONES_TON[ton]}</Text>
      </View>
      <View style={styles.bandeauTextes}>
        {titre ? <Text style={[styles.bandeauTitre, { color: t.texte }]}>{titre}</Text> : null}
        <Text style={[styles.bandeauMessage, { color: t.texte }]}>{message}</Text>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Champ de saisie                                                     */
/* ------------------------------------------------------------------ */

interface ChampTexteProps extends TextInputProps {
  libelle: string;
  aide?: string;
  erreur?: string | null;
  obligatoire?: boolean;
  conteneurStyle?: StyleProp<ViewStyle>;
}

export function ChampTexte({
  libelle,
  aide,
  erreur,
  obligatoire,
  conteneurStyle,
  style,
  onFocus,
  onBlur,
  editable = true,
  ...props
}: ChampTexteProps) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={[styles.champ, conteneurStyle]}>
      <Text style={typo.etiquette}>
        {libelle}
        {obligatoire ? <Text style={styles.obligatoire}> *</Text> : null}
      </Text>
      <TextInput
        accessibilityLabel={libelle}
        placeholderTextColor={couleurs.texteDesactive}
        editable={editable}
        onFocus={(e) => {
          setFocus(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocus(false);
          onBlur?.(e);
        }}
        style={[
          styles.saisie,
          props.multiline && styles.saisieMulti,
          focus && styles.saisieFocus,
          erreur ? styles.saisieErreur : null,
          !editable && styles.saisieInactive,
          style,
        ]}
        {...props}
      />
      {erreur ? (
        <Text style={styles.erreur}>{erreur}</Text>
      ) : aide ? (
        <Text style={typo.legende}>{aide}</Text>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Contrôle segmenté                                                   */
/* ------------------------------------------------------------------ */

interface SegmentProps<T extends string> {
  options: { valeur: T; libelle: string }[];
  valeur: T;
  onChange: (valeur: T) => void;
  style?: StyleProp<ViewStyle>;
}

export function Segment<T extends string>({ options, valeur, onChange, style }: SegmentProps<T>) {
  return (
    <View accessibilityRole="tablist" style={[styles.segment, style]}>
      {options.map((option) => {
        const actif = option.valeur === valeur;
        return (
          <Pressable
            key={option.valeur}
            accessibilityRole="tab"
            accessibilityState={{ selected: actif }}
            onPress={() => onChange(option.valeur)}
            style={[styles.segmentOption, actif && styles.segmentOptionActive]}
          >
            <Text
              numberOfLines={1}
              style={[styles.segmentTexte, actif && styles.segmentTexteActif]}
            >
              {option.libelle}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* État vide                                                           */
/* ------------------------------------------------------------------ */

interface EtatVideProps {
  titre: string;
  message?: string;
  icone?: string;
  action?: ReactNode;
}

export function EtatVide({ titre, message, icone = '◎', action }: EtatVideProps) {
  return (
    <View style={styles.vide}>
      <View style={styles.videIcone}>
        <Text style={styles.videIconeTexte}>{icone}</Text>
      </View>
      <Text style={[typo.sousTitre, styles.centre]}>{titre}</Text>
      {message ? <Text style={[typo.legende, styles.centre]}>{message}</Text> : null}
      {action}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Ligne libellé / valeur                                              */
/* ------------------------------------------------------------------ */

interface LigneInfoProps {
  libelle: string;
  valeur?: ReactNode;
  derniere?: boolean;
}

export function LigneInfo({ libelle, valeur, derniere = false }: LigneInfoProps) {
  return (
    <View style={[styles.ligne, !derniere && styles.ligneSeparee]}>
      <Text style={styles.ligneLibelle}>{libelle}</Text>
      {typeof valeur === 'string' || typeof valeur === 'number' || valeur == null ? (
        <Text style={styles.ligneValeur} selectable>
          {valeur ?? '—'}
        </Text>
      ) : (
        valeur
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  carte: {
    backgroundColor: couleurs.surface,
    borderRadius: rayon.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: couleurs.bordure,
    padding: espace.lg,
    gap: espace.md,
  },
  cartePlate: { backgroundColor: couleurs.fond, borderWidth: 1 },

  enTete: { flexDirection: 'row', alignItems: 'flex-end', gap: espace.md },
  enTeteTextes: { flex: 1, gap: espace.xs },
  enTeteDescription: { ...typo.legende, color: couleurs.texteSecondaire, lineHeight: 19 },

  pastille: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderWidth: 1,
    borderRadius: rayon.pilule,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pastillePoint: { width: 6, height: 6, borderRadius: 3 },
  pastilleTexte: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },

  bandeau: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: espace.md,
    borderWidth: 1,
    borderRadius: rayon.md,
    padding: espace.md,
  },
  bandeauIcone: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  bandeauIconeTexte: { color: couleurs.texteInverse, fontSize: 12, fontWeight: '800' },
  bandeauTextes: { flex: 1, gap: 2 },
  bandeauTitre: { fontSize: 14, fontWeight: '700' },
  bandeauMessage: { fontSize: 13, lineHeight: 19 },

  champ: { gap: 6 },
  obligatoire: { color: couleurs.orange },
  saisie: {
    minHeight: CIBLE_TACTILE + 2,
    borderWidth: 1,
    borderColor: couleurs.bordureForte,
    borderRadius: rayon.md,
    backgroundColor: couleurs.surface,
    paddingHorizontal: 14,
    fontSize: 15,
    color: couleurs.texte,
  },
  saisieMulti: { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' },
  saisieFocus: { borderColor: couleurs.orange, borderWidth: 1.5 },
  saisieErreur: { borderColor: couleurs.dangerVif, backgroundColor: couleurs.dangerFond },
  saisieInactive: { backgroundColor: couleurs.surfaceDouce, color: couleurs.texteDiscret },
  erreur: { fontSize: 12, lineHeight: 17, color: couleurs.danger, fontWeight: '600' },

  segment: {
    flexDirection: 'row',
    backgroundColor: couleurs.surfaceDouce,
    borderRadius: rayon.md,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    padding: 4,
    gap: 4,
  },
  segmentOption: {
    flex: 1,
    minHeight: CIBLE_TACTILE - 6,
    borderRadius: rayon.sm + 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  segmentOptionActive: { backgroundColor: couleurs.encre, ...ombres.douce },
  segmentTexte: { fontSize: 13, fontWeight: '600', color: couleurs.texteSecondaire },
  segmentTexteActif: { color: couleurs.texteInverse, fontWeight: '700' },

  vide: { alignItems: 'center', gap: espace.sm, paddingVertical: espace.xxl, paddingHorizontal: espace.lg },
  videIcone: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: couleurs.orangeLueur,
    borderWidth: 1,
    borderColor: couleurs.orangePale,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: espace.xs,
  },
  videIconeTexte: { fontSize: 24, color: couleurs.orange },
  centre: { textAlign: 'center' },

  ligne: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: espace.md,
    paddingVertical: 10,
  },
  ligneSeparee: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: couleurs.bordure },
  ligneLibelle: { fontSize: 13, color: couleurs.texteDiscret, flexShrink: 0, maxWidth: '45%' },
  ligneValeur: { flex: 1, fontSize: 14, fontWeight: '600', color: couleurs.texte, textAlign: 'right' },
});
