import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ecouterStatutMouvements,
  lireStatutMouvements,
  synchroniserMouvements,
  type MouvementSyncStatus,
} from '../services/mouvement-sync.service';
import {
  ecouterStatutSynchronisation,
  lireStatutSynchronisation,
  synchroniserDistributions,
  type DistributionSyncStatus,
} from '../services/distribution-sync.service';
import { couleurs, espace, rayon, tons } from '../theme';

export default function SyncStatusBanner() {
  const [status, setStatus] = useState<DistributionSyncStatus>(lireStatutSynchronisation());

  const [mouvements, setMouvements] = useState<MouvementSyncStatus>(lireStatutMouvements());

  useEffect(() => {
    const unsubscribe = ecouterStatutSynchronisation(setStatus);
    const unsubscribeMouvements = ecouterStatutMouvements(setMouvements);
    return () => {
      unsubscribe();
      unsubscribeMouvements();
    };
  }, []);

  const enAttente = status.enAttente + mouvements.enAttente;
  const synchronisationEnCours = status.synchronisationEnCours || mouvements.synchronisationEnCours;
  const dernierErreur = status.dernierErreur || mouvements.dernierErreur;

  // Vert = en ligne, ambre = hors ligne, neutre = vérification en cours.
  const ton = status.enLigne === null ? tons.neutre : status.enLigne ? tons.succes : tons.alerte;
  const couleur = ton.texte;
  const reseau = status.enLigne === null ? 'Vérification du réseau…' : status.enLigne ? 'En ligne' : 'Hors ligne';

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.wrapper, { backgroundColor: ton.fond, borderBottomColor: ton.bordure }]}
    >
      <View style={styles.banner}>
        {synchronisationEnCours ? (
          <ActivityIndicator size="small" color={couleur} />
        ) : (
          <View style={[styles.halo, { borderColor: ton.bordure }]}>
            <View style={[styles.indicator, { backgroundColor: couleur }]} />
          </View>
        )}
        <Text style={[styles.network, { color: couleur }]}>{reseau}</Text>
        {enAttente > 0 && (
          <Text style={[styles.pending, { color: couleur }]} numberOfLines={1}>
            {enAttente} opération{enAttente > 1 ? 's' : ''} en attente
          </Text>
        )}
        {enAttente > 0 && !synchronisationEnCours && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Synchroniser les opérations en attente"
            hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            onPress={() => {
              void synchroniserDistributions(true);
              void synchroniserMouvements(true);
            }}
            style={({ pressed }) => [
              styles.syncBtn,
              { borderColor: couleur },
              pressed && styles.presse,
            ]}
          >
            <Text style={[styles.syncBtnText, { color: couleur }]}>Synchroniser</Text>
          </Pressable>
        )}
        {synchronisationEnCours && (
          <Text style={[styles.pending, { color: couleur }]}>Synchronisation…</Text>
        )}
      </View>
      {!!dernierErreur && (
        <Text accessibilityRole="alert" style={styles.errorText}>
          {dernierErreur}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: espace.lg,
    paddingVertical: espace.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  banner: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: espace.sm, flexWrap: 'wrap' },
  halo: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indicator: { width: 8, height: 8, borderRadius: 4 },
  network: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  pending: { marginLeft: 'auto', fontSize: 12, fontWeight: '600', flexShrink: 1 },
  syncBtn: {
    minHeight: 30,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: rayon.pilule,
    paddingHorizontal: espace.md,
    backgroundColor: couleurs.surface,
  },
  syncBtnText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  presse: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  errorText: { color: couleurs.danger, fontSize: 12, lineHeight: 17, marginTop: espace.xs, fontWeight: '600' },
});
