import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';

import { CIBLE_TACTILE, couleurs, espace, ombres, rayon, typo } from '../theme';
import { Bouton } from './ui/Bouton';

export interface SubscriptionBlockedBannerProps {
  /** Indique si l'abonnement du responsable entreprise est expiré ou inactif. */
  blocked: boolean;
  /** Message détaillant le motif du blocage (ex: réponse 403 SUBSCRIPTION_EXPIRED). */
  message?: string;
  /** Action optionnelle pour re-vérifier l'état de l'abonnement. */
  onRetry?: () => void;
  /** Style additionnel optionnel pour le conteneur de bannière. */
  style?: ViewStyle;
}

export interface SubscriptionBlockedGuardProps {
  blocked: boolean;
  message?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}

export const SubscriptionBlockedBanner: React.FC<
  SubscriptionBlockedBannerProps
> = ({
  blocked,
  message = "Abonnement expiré ou inactif : le scan de numéro de série et la recherche de produits sont bloqués. Contactez le Superadmin pour réactivation.",
  onRetry,
  style,
}) => {
  if (!blocked) {
    return null;
  }

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.banner, style]}
    >
      <View style={styles.headerRow}>
        {/* Cadenas dessiné en pur style : aucune dépendance d'icônes. */}
        <View style={styles.cadenas} accessibilityElementsHidden importantForAccessibility="no">
          <View style={styles.cadenasAnse} />
          <View style={styles.cadenasCorps} />
        </View>
        <View style={styles.headerTextes}>
          <Text style={styles.surtitre}>Abonnement</Text>
          <Text accessibilityRole="header" style={styles.title}>Accès verrouillé</Text>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText} numberOfLines={1}>SUBSCRIPTION_EXPIRED</Text>
        </View>
      </View>

      <Text style={styles.message}>{message}</Text>

      {onRetry && (
        <Bouton
          titre="Actualiser le statut"
          variante="danger"
          taille="compact"
          icone="↻"
          onPress={onRetry}
          accessibilityHint="Vérifie à nouveau l'état de l'abonnement"
          style={styles.retryButton}
        />
      )}
    </View>
  );
};

/**
 * Composant garde-fou pour les écrans de scan et de recherche :
 * affiche la bannière de blocage et désactive/masque l'interaction avec les enfants
 * lorsque `blocked` est vrai.
 */
export const SubscriptionBlockedGuard: React.FC<
  SubscriptionBlockedGuardProps
> = ({ blocked, message, onRetry, children }) => {
  if (!blocked) {
    return <>{children}</>;
  }

  return (
    <View style={styles.guardContainer}>
      <SubscriptionBlockedBanner
        blocked={blocked}
        message={message}
        onRetry={onRetry}
      />
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.disabledContent}
      >
        {children}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    backgroundColor: couleurs.surface,
    borderColor: couleurs.dangerBordure,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderLeftColor: couleurs.dangerVif,
    borderRadius: rayon.lg,
    padding: espace.lg,
    marginBottom: espace.md,
    gap: espace.md,
    ...ombres.douce,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
  },
  cadenas: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: couleurs.dangerFond,
    borderWidth: 1,
    borderColor: couleurs.dangerBordure,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cadenasAnse: {
    width: 12,
    height: 9,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: couleurs.danger,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    marginBottom: -1,
  },
  cadenasCorps: {
    width: 16,
    height: 11,
    borderRadius: 3,
    backgroundColor: couleurs.danger,
  },
  headerTextes: { flex: 1, gap: 2 },
  surtitre: { ...typo.surtitre, color: couleurs.danger },
  title: { ...typo.sousTitre, color: couleurs.danger },
  badge: {
    backgroundColor: couleurs.dangerFond,
    borderWidth: 1,
    borderColor: couleurs.dangerBordure,
    borderRadius: rayon.pilule,
    paddingHorizontal: espace.sm,
    paddingVertical: 3,
    flexShrink: 1,
  },
  badgeText: {
    color: couleurs.danger,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  message: {
    ...typo.corps,
    fontSize: 14,
    lineHeight: 21,
    color: couleurs.texteSecondaire,
  },
  retryButton: {
    alignSelf: 'flex-start',
    minHeight: CIBLE_TACTILE,
  },
  guardContainer: {
    flex: 1,
  },
  disabledContent: {
    opacity: 0.35,
  },
});

export default SubscriptionBlockedBanner;
