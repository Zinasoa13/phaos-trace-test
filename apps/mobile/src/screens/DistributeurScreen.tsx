import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../store/auth.store';
import { getAgentTypeLabel } from '../services/auth.service';
import { couleurs, espace, rayon } from '../theme';
import DistributionScreen from './DistributionScreen';

interface DistributeurScreenProps {
  route?: { params?: { productId?: string; numeroSerie?: string; modele?: string } };
  navigation?: {
    navigate: (route: 'ScannerQr', params?: { mode?: 'distribution' }) => void;
    goBack?: () => void;
  };
}

/**
 * Interface principale de l'Agent Terrain (PHAOS / Distributeur / Revendeur).
 * Intègre le formulaire de distribution produit dont la validation déclenche
 * automatiquement la mise à jour du statut du produit et de son QR code à « distribue ».
 */
export default function DistributeurScreen({ route, navigation }: DistributeurScreenProps = {}) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [deconnexionEnCours, setDeconnexionEnCours] = useState(false);

  const agentLabel = getAgentTypeLabel(user?.type_agent);
  const nomComplet = [user?.prenom, user?.nom].filter(Boolean).join(' ').trim() || user?.nom_utilisateur || 'Agent terrain';
  // Initiales affichées dans la pastille d'identité (rendu uniquement).
  const initiales =
    nomComplet
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((mot) => mot[0]?.toUpperCase())
      .join('') || 'AT';

  async function handleLogout() {
    if (deconnexionEnCours) return;
    setDeconnexionEnCours(true);
    try {
      await logout();
      router.replace('/LoginScreen' as never);
    } finally {
      setDeconnexionEnCours(false);
    }
  }

  return (
    <View style={styles.wrapper}>
      <View style={styles.topBar}>
        <View style={styles.lueur} pointerEvents="none" />
        <View style={styles.avatar}>
          <Text style={styles.avatarTexte}>{initiales}</Text>
        </View>
        <View style={styles.roleInfo}>
          <Text style={styles.badgeText} numberOfLines={1}>
            {agentLabel.toUpperCase()} • DISTRIBUTION
          </Text>
          <Text style={styles.userName} numberOfLines={1}>
            {nomComplet}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Se déconnecter"
          accessibilityState={{ disabled: deconnexionEnCours, busy: deconnexionEnCours }}
          onPress={() => void handleLogout()}
          disabled={deconnexionEnCours}
          hitSlop={8}
          style={({ pressed }) => [
            styles.logoutBtn,
            pressed && styles.presse,
            deconnexionEnCours && styles.inactif,
          ]}
        >
          {deconnexionEnCours ? (
            <ActivityIndicator size="small" color={couleurs.texteInverseDoux} />
          ) : (
            <Text style={styles.logoutText}>Déconnexion</Text>
          )}
        </Pressable>
      </View>

      <View style={styles.content}>
        <DistributionScreen route={route} navigation={navigation} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: couleurs.fond,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    paddingHorizontal: espace.lg,
    paddingVertical: espace.md,
    backgroundColor: couleurs.encre,
    overflow: 'hidden',
  },
  lueur: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    right: -60,
    top: -90,
    backgroundColor: 'rgba(234, 88, 12, 0.2)',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: couleurs.orange,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  avatarTexte: { color: couleurs.texteInverse, fontWeight: '800', fontSize: 14, letterSpacing: 0.5 },
  roleInfo: {
    flex: 1,
    gap: 2,
  },
  badgeText: {
    color: couleurs.orangeClair,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  userName: {
    color: couleurs.texteInverse,
    fontSize: 15,
    fontWeight: '700',
  },
  logoutBtn: {
    minHeight: 40,
    minWidth: 104,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: rayon.pilule,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  logoutText: {
    color: couleurs.bordure,
    fontSize: 12.5,
    fontWeight: '700',
  },
  presse: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  inactif: { opacity: 0.6 },
  content: {
    flex: 1,
  },
});
