import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { authenticatedFetch } from '../services/api-client';
import { useAuthStore } from '../store/auth.store';
import { couleurs, espace, ombres, rayon, typo } from '../theme';

import { API_BASE_URL as API_BASE } from '../services/api-base';

const CLIENT_ROLES = new Set([
  'RESPONSABLE_ENTREPRISE',
  'BAILLEUR',
  'MINISTERE',
]);

interface MonAbonnementResponse {
  est_soumis_abonnement: boolean;
  est_actif: boolean;
  statut: string;
  pourcentage_restant: number;
  jours_restants: number;
  date_expiration: string | null;
}

function formatDateFr(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Tâche 1.6 — En-tête d'état d'abonnement Mobile.
 * Affiche l'état actif de l'abonnement (cycle 30j, % restant, échéance)
 * et reflète immédiatement l'état bloqué en cas d'expiration.
 */
export const SubscriptionStatusHeader: React.FC = () => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const role = useAuthStore((s) => s.role);
  const subscriptionBlocked = useAuthStore((s) => s.subscriptionBlocked);
  const subscriptionBlockedMessage = useAuthStore(
    (s) => s.subscriptionBlockedMessage,
  );
  const setSubscriptionBlocked = useAuthStore((s) => s.setSubscriptionBlocked);

  const [status, setStatus] = useState<MonAbonnementResponse | null>(null);

  const upperRole = (role || '').toUpperCase();
  const isClientRole = CLIENT_ROLES.has(upperRole);

  useEffect(() => {
    if (!isAuthenticated || !isClientRole) {
      setStatus(null);
      return;
    }

    let actif = true;
    authenticatedFetch(`${API_BASE}/api/v1/abonnements/me`, { method: 'GET' })
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json().catch(() => null);
        const data = (json?.data ?? json) as MonAbonnementResponse | null;
        if (!actif || !data) return;
        setStatus(data);
        if (data.est_soumis_abonnement && !data.est_actif) {
          setSubscriptionBlocked(
            "Votre abonnement d'un mois est expiré ou inactif. Veuillez contacter le Superadmin.",
          );
        }
      })
      .catch(() => {
        // Ignore hors-ligne ponctuel
      });

    return () => {
      actif = false;
    };
  }, [isAuthenticated, isClientRole, subscriptionBlocked, setSubscriptionBlocked]);

  if (!isAuthenticated || !isClientRole) {
    return null;
  }

  const isLocked =
    subscriptionBlocked ||
    (status !== null && status.est_soumis_abonnement && !status.est_actif);

  if (isLocked) {
    return (
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[styles.box, styles.blockedBox]}
      >
        <View style={styles.rowBetween}>
          <View style={styles.titreLigne}>
            <View style={[styles.point, styles.pointBloque]} />
            <Text style={styles.blockedTitle} numberOfLines={1}>
              Abonnement expiré / bloqué
            </Text>
          </View>
          <View style={styles.blockedCode}>
            <Text style={styles.blockedCodeText} numberOfLines={1}>
              SUBSCRIPTION_EXPIRED
            </Text>
          </View>
        </View>
        <Text style={styles.blockedText} numberOfLines={2}>
          {subscriptionBlockedMessage ||
            "L'accès au scan et à la recherche est verrouillé."}
        </Text>
      </View>
    );
  }

  if (!status) {
    return null;
  }

  const pct = Math.max(
    0,
    Math.min(100, Math.round(status.pourcentage_restant * 10) / 10),
  );
  // Teinte de la jauge : vert confortable, ambre quand l'échéance approche.
  const jaugeFaible = pct <= 20;

  return (
    <View
      accessible
      accessibilityLabel={`Abonnement actif, ${pct} % restant, ${status.jours_restants} jour(s) restant(s)`}
      style={[styles.box, styles.activeBox]}
    >
      <View style={styles.rowBetween}>
        <View style={styles.titreLigne}>
          <View style={[styles.point, styles.pointActif]} />
          <Text style={styles.activeTitle} numberOfLines={1}>
            Abonnement Actif · 30 jours
          </Text>
        </View>
        <View style={[styles.activeBadge, jaugeFaible && styles.activeBadgeAlerte]}>
          <Text style={[styles.activeBadgeText, jaugeFaible && styles.texteAlerte]}>
            {pct}% restant
          </Text>
        </View>
      </View>
      <View style={styles.jauge}>
        <View
          style={[
            styles.jaugeRemplie,
            jaugeFaible && styles.jaugeRemplieAlerte,
            { width: `${pct}%` },
          ]}
        />
      </View>
      <Text style={styles.activeSubtitle} numberOfLines={1}>
        {status.jours_restants} jour(s) restant(s)
        {status.date_expiration
          ? ` · Échéance : ${formatDateFr(status.date_expiration)}`
          : ''}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    backgroundColor: couleurs.surface,
    borderWidth: 1,
    borderRadius: rayon.md + 2,
    paddingHorizontal: espace.md + 2,
    paddingVertical: espace.md,
    gap: espace.sm,
    ...ombres.douce,
  },
  activeBox: {
    borderColor: couleurs.succesBordure,
  },
  blockedBox: {
    borderColor: couleurs.dangerBordure,
    backgroundColor: couleurs.dangerFond,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espace.sm,
  },
  titreLigne: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.sm,
  },
  point: { width: 8, height: 8, borderRadius: 4 },
  pointActif: { backgroundColor: couleurs.succes },
  pointBloque: { backgroundColor: couleurs.dangerVif },
  activeTitle: {
    flexShrink: 1,
    color: couleurs.texte,
    fontSize: 13,
    fontWeight: '700',
  },
  activeBadge: {
    backgroundColor: couleurs.succesFond,
    borderWidth: 1,
    borderColor: couleurs.succesBordure,
    paddingHorizontal: espace.sm,
    paddingVertical: 2,
    borderRadius: rayon.pilule,
  },
  activeBadgeAlerte: {
    backgroundColor: couleurs.alerteFond,
    borderColor: couleurs.alerteBordure,
  },
  activeBadgeText: {
    color: couleurs.succes,
    fontSize: 11,
    fontWeight: '800',
  },
  texteAlerte: { color: couleurs.alerte },
  jauge: {
    height: 5,
    borderRadius: rayon.pilule,
    backgroundColor: couleurs.surfaceDouce,
    overflow: 'hidden',
  },
  jaugeRemplie: {
    height: '100%',
    borderRadius: rayon.pilule,
    backgroundColor: couleurs.succes,
  },
  jaugeRemplieAlerte: { backgroundColor: couleurs.orange },
  activeSubtitle: {
    ...typo.legende,
    fontSize: 12,
    color: couleurs.texteDiscret,
  },
  blockedTitle: {
    flexShrink: 1,
    color: couleurs.danger,
    fontSize: 13,
    fontWeight: '700',
  },
  blockedCode: {
    backgroundColor: couleurs.dangerVif,
    paddingHorizontal: espace.sm,
    paddingVertical: 2,
    borderRadius: rayon.pilule,
  },
  blockedCodeText: {
    color: couleurs.texteInverse,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  blockedText: {
    color: couleurs.danger,
    fontSize: 12,
    lineHeight: 17,
  },
});

export default SubscriptionStatusHeader;
