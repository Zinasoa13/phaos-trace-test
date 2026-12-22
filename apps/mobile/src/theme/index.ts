import { Platform, type TextStyle, type ViewStyle } from 'react-native';

/**
 * Jetons de design du mobile PHAOS TRACE.
 *
 * Reprend le code couleur du web (apps/web/src/styles.css) : encre bleu nuit
 * #0F172A, orange #EA580C, gris ardoise, et les tons sémantiques
 * succès / alerte / danger / info. Tous les écrans doivent passer par ces
 * jetons plutôt que par des couleurs codées en dur.
 */
export const couleurs = {
  // Marque
  encre: '#0F172A',
  encreDouce: '#1E293B',
  encreBordure: '#334155',
  orange: '#EA580C',
  orangeVif: '#F97316',
  orangeClair: '#FB923C',
  orangePale: '#FFEDD5',
  orangeLueur: '#FFF7ED',

  // Surfaces
  fond: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceDouce: '#F1F5F9',
  bordure: '#E2E8F0',
  bordureForte: '#CBD5E1',

  // Texte
  texte: '#0F172A',
  texteSecondaire: '#475569',
  texteDiscret: '#64748B',
  texteDesactive: '#94A3B8',
  texteInverse: '#FFFFFF',
  texteInverseDoux: '#CBD5E1',

  // Tons sémantiques (texte / fond / bordure)
  succes: '#15803D',
  succesVif: '#22C55E',
  succesFond: '#F0FDF4',
  succesBordure: '#BBF7D0',
  alerte: '#92400E',
  alerteFond: '#FFFBEB',
  alerteBordure: '#FDE68A',
  danger: '#B91C1C',
  dangerVif: '#DC2626',
  dangerFond: '#FEF2F2',
  dangerBordure: '#FECACA',
  info: '#1D4ED8',
  infoVif: '#2563EB',
  infoFond: '#EFF6FF',
  infoBordure: '#BFDBFE',
  teal: '#0F766E',
  tealFond: '#F0FDFA',

  voile: 'rgba(15, 23, 42, 0.55)',
} as const;

export type Ton = 'neutre' | 'marque' | 'succes' | 'alerte' | 'danger' | 'info';

export const tons: Record<Ton, { texte: string; fond: string; bordure: string }> = {
  neutre: { texte: couleurs.texteSecondaire, fond: couleurs.surfaceDouce, bordure: couleurs.bordure },
  marque: { texte: '#C2410C', fond: couleurs.orangeLueur, bordure: couleurs.orangePale },
  succes: { texte: couleurs.succes, fond: couleurs.succesFond, bordure: couleurs.succesBordure },
  alerte: { texte: couleurs.alerte, fond: couleurs.alerteFond, bordure: couleurs.alerteBordure },
  danger: { texte: couleurs.danger, fond: couleurs.dangerFond, bordure: couleurs.dangerBordure },
  info: { texte: couleurs.info, fond: couleurs.infoFond, bordure: couleurs.infoBordure },
};

/** Grille de 4 pt. */
export const espace = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const rayon = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pilule: 999,
} as const;

/** Hauteur minimale d'une cible tactile (Material 48 dp / Apple 44 pt). */
export const CIBLE_TACTILE = 48;

export const typo = {
  affiche: { fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.6, color: couleurs.texte },
  titre: { fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.3, color: couleurs.texte },
  sousTitre: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: couleurs.texte },
  corps: { fontSize: 15, lineHeight: 22, fontWeight: '400', color: couleurs.texte },
  corpsFort: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: couleurs.texte },
  legende: { fontSize: 13, lineHeight: 18, fontWeight: '400', color: couleurs.texteDiscret },
  etiquette: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: couleurs.texteSecondaire },
  surtitre: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: couleurs.orange,
  },
  chiffre: { fontSize: 24, lineHeight: 28, fontWeight: '800', letterSpacing: -0.5, color: couleurs.texte },
} satisfies Record<string, TextStyle>;

function ombre(hauteur: number, opacite: number, flou: number, elevation: number): ViewStyle {
  return Platform.select<ViewStyle>({
    web: { boxShadow: `0 ${hauteur}px ${flou * 2}px rgba(15, 23, 42, ${opacite})` } as ViewStyle,
    default: {
      shadowColor: couleurs.encre,
      shadowOffset: { width: 0, height: hauteur },
      shadowOpacity: opacite,
      shadowRadius: flou,
      elevation,
    },
  }) as ViewStyle;
}

export const ombres = {
  aucune: {} as ViewStyle,
  douce: ombre(1, 0.06, 3, 1),
  carte: ombre(6, 0.07, 14, 3),
  elevee: ombre(12, 0.12, 24, 8),
  orange: Platform.select<ViewStyle>({
    web: { boxShadow: '0 8px 20px rgba(234, 88, 12, 0.28)' } as ViewStyle,
    default: {
      shadowColor: couleurs.orange,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.28,
      shadowRadius: 12,
      elevation: 5,
    },
  }) as ViewStyle,
};

/** Options communes des en-têtes de pile (expo-router Stack). */
export const optionsEnTete = {
  headerStyle: { backgroundColor: couleurs.surface },
  headerTintColor: couleurs.encre,
  headerTitleStyle: { fontWeight: '700' as const, fontSize: 17, color: couleurs.encre },
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal' as const,
  contentStyle: { backgroundColor: couleurs.fond },
};
