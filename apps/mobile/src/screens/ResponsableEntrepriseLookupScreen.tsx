import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authenticatedFetch } from '../services/api-client';
import { authStorage } from '../services/auth.storage';
import { useAuthStore } from '../store/auth.store';
import {
  SubscriptionBlockedBanner,
  SubscriptionBlockedGuard,
} from '../components/SubscriptionBlockedBanner';
import { SubscriptionStatusHeader } from '../components/SubscriptionStatusHeader';
import { Bouton } from '../components/ui/Bouton';
import { Carte, LigneInfo, Pastille } from '../components/ui/Elements';
import { CIBLE_TACTILE, couleurs, espace, ombres, rayon, typo } from '../theme';

import { API_BASE_URL as API_BASE } from '../services/api-base';
import { CadreVisee } from '../components/ui/CadreVisee';

interface DolibarrProductLookupResult {
  produit: {
    id: string;
    numero_serie: string;
    modele: string;
    categorie?: string;
    combustible?: string;
    materiau?: string;
    dimensions?: string;
    prix_indicatif?: number;
    statut_conformite?: string;
    statut_stock?: string;
    codeQr?: { id: string; code: string; statut: string } | null;
    lotProduit?: { id: string; code_lot: string } | null;
  } | null;
  dolibarr: {
    id?: string | number;
    ref?: string;
    label?: string;
    description?: string;
    note_public?: string;
    price?: string | number;
    price_ttc?: string | number;
    status?: string | number;
  } | null;
  statut_stock_effectif: string | null;
  stock_disponible: number | null;
  disponible: boolean;
  source_statut_stock: 'phaos' | 'dolibarr';
  source_donnees: 'dolibarr' | 'local_fallback';
  dolibarr_indisponible: boolean;
  message_information?: string;
}

/**
 * Écran dédié au RESPONSABLE ENTREPRISE (lecture seule).
 * Permet uniquement le scan QR code ou la recherche par numéro de série
 * et affiche la fiche produit provenant de Dolibarr sans aucun droit de modification.
 */
export default function ResponsableEntrepriseLookupScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraActive, setCameraActive] = useState(false);
  const [queryText, setQueryText] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(
    'Scannez un QR code ou saisissez un numéro de série pour consulter la fiche produit Dolibarr.',
  );
  const [fiche, setFiche] = useState<DolibarrProductLookupResult | null>(null);
  const [deconnexionEnCours, setDeconnexionEnCours] = useState(false);

  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const subscriptionBlocked = useAuthStore((s) => s.subscriptionBlocked);
  const subscriptionBlockedMessage = useAuthStore((s) => s.subscriptionBlockedMessage);
  const clearSubscriptionBlocked = useAuthStore((s) => s.clearSubscriptionBlocked);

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

  async function rechercherFicheDolibarr(rawQuery: string) {
    const terme = rawQuery.trim();
    if (subscriptionBlocked || loading || !terme) {
      if (!terme) {
        setFeedback('Veuillez saisir ou scanner un QR code / numéro de série.');
      }
      return;
    }

    setLoading(true);
    setCameraActive(false);
    setFiche(null);
    setFeedback(`Consultation Dolibarr pour « ${terme} »…`);

    try {
      const token = await authStorage.getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE}/api/v1/dolibarr/products/lookup?q=${encodeURIComponent(terme)}`,
        {
          headers: {
            'x-channel': 'MOBILE',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        },
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const msg = Array.isArray(body.message) ? body.message.join(', ') : body.message;
        throw new Error(msg || `Erreur serveur (${response.status})`);
      }

      const resultat: DolibarrProductLookupResult = body.data ?? body;
      setFiche(resultat);
      setFeedback(
        resultat.dolibarr_indisponible
          ? resultat.message_information || 'Dolibarr indisponible : données locales affichées.'
          : resultat.source_statut_stock === 'phaos'
            ? 'Fiche Dolibarr chargée; statut et disponibilité confirmés par le registre PHAOS.'
            : 'Fiche produit Dolibarr chargée en lecture seule.',
      );
    } catch (e: unknown) {
      const msg =
        e instanceof Error && e.message.trim().length > 0
          ? e.message
          : 'Produit introuvable ou consultation impossible.';
      setFeedback(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleCamera() {
    if (subscriptionBlocked) return;
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setFeedback('Autorisation caméra refusée.');
        return;
      }
    }
    setCameraActive((prev) => !prev);
  }

  const nomComplet = [user?.prenom, user?.nom].filter(Boolean).join(' ').trim() || user?.nom_utilisateur || 'Responsable Entreprise';

  const initiales =
    nomComplet
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((mot) => mot[0]?.toUpperCase())
      .join('') || 'RE';

  /** En-tête « hero » encre : identité, rôle et déconnexion (pas d'en-tête de pile). */
  function renderEnTete(afficherNom: boolean) {
    return (
      <View style={[styles.hero, { paddingTop: insets.top + espace.lg }]}>
        <View style={styles.heroLueur} pointerEvents="none" />
        <View style={styles.topRow}>
          <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no">
            <Text style={styles.avatarTexte}>{initiales}</Text>
          </View>
          <View style={styles.identite}>
            <Text style={styles.headerBadgeText} numberOfLines={1}>RESPONSABLE ENTREPRISE • LECTURE SEULE</Text>
            {afficherNom && <Text style={styles.userSub} numberOfLines={1}>{nomComplet}</Text>}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Se déconnecter"
            accessibilityState={{ busy: deconnexionEnCours, disabled: deconnexionEnCours }}
            onPress={() => void handleLogout()}
            disabled={deconnexionEnCours}
            hitSlop={8}
            style={({ pressed }) => [styles.logoutBtn, pressed && styles.presse]}
          >
            <Text style={styles.logoutText}>{deconnexionEnCours ? '...' : 'Déconnexion'}</Text>
          </Pressable>
        </View>
        <Text accessibilityRole="header" style={styles.title}>Consultation Fiche Produit Dolibarr</Text>
      </View>
    );
  }

  if (subscriptionBlocked) {
    return (
      <View style={styles.wrapper}>
        {renderEnTete(false)}
        <View style={[styles.container, { paddingBottom: insets.bottom + espace.xxl }]}>
          <SubscriptionStatusHeader />
          <SubscriptionBlockedBanner
            blocked={subscriptionBlocked}
            message={subscriptionBlockedMessage ?? undefined}
            onRetry={clearSubscriptionBlocked}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      {renderEnTete(true)}
      <ScrollView
        contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + espace.xxl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <SubscriptionStatusHeader />

        <SubscriptionBlockedGuard
          blocked={subscriptionBlocked}
          message={subscriptionBlockedMessage ?? undefined}
          onRetry={clearSubscriptionBlocked}
        >
          <Carte>
            <Text style={styles.label}>Recherche par numéro de série ou code QR</Text>
            <View style={styles.searchRow}>
              <TextInput
                value={queryText}
                onChangeText={setQueryText}
                placeholder="Ex: PHS-2026-FBA-000123"
                placeholderTextColor={couleurs.texteDesactive}
                accessibilityLabel="Numéro de série ou code QR"
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="search"
                style={styles.input}
                onSubmitEditing={() => void rechercherFicheDolibarr(queryText)}
              />
              <Bouton
                titre="Rechercher"
                variante="sombre"
                taille="compact"
                chargement={loading}
                onPress={() => void rechercherFicheDolibarr(queryText)}
                style={styles.searchBtn}
              />
            </View>
          </Carte>

          <Bouton
            titre={cameraActive ? 'Fermer le scanner QR' : 'Scanner un QR code'}
            variante={cameraActive ? 'secondaire' : 'primaire'}
            icone={cameraActive ? '✕' : '▦'}
            desactive={loading}
            pleineLargeur
            onPress={() => void handleToggleCamera()}
          />

          {cameraActive && (
            <View style={styles.cameraContainer}>
              <CameraView
                style={styles.camera}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={
                  loading ? undefined : ({ data }) => void rechercherFicheDolibarr(data)
                }
              />
              <CadreVisee mode="qr" etat={loading ? 'detecte' : 'recherche'} />
            </View>
          )}

          <View style={styles.feedbackCarte}>
            <View style={[styles.feedbackPoint, loading && styles.feedbackPointActif]} />
            <Text accessibilityLiveRegion="polite" style={styles.feedback}>
              {feedback}
            </Text>
          </View>

          {fiche && (
            <Carte accent={couleurs.orange} style={styles.resultCard}>
              <View style={styles.resultHeader}>
                <View style={styles.resultTitres}>
                  <Text style={styles.resultSurtitre}>Fiche produit</Text>
                  <Text accessibilityRole="header" style={styles.resultTitle} numberOfLines={2}>
                    {fiche.dolibarr?.label || fiche.produit?.modele || 'Fiche Produit'}
                  </Text>
                </View>
                <Pastille
                  libelle={fiche.source_donnees === 'dolibarr' ? 'Dolibarr' : 'Local'}
                  ton={fiche.source_donnees === 'dolibarr' ? 'succes' : 'alerte'}
                />
              </View>

              <View>
                <LigneInfo libelle="Référence Dolibarr" valeur={fiche.dolibarr?.ref || fiche.produit?.numero_serie || '—'} />
                <LigneInfo libelle="Numéro de série" valeur={fiche.produit?.numero_serie || fiche.dolibarr?.ref || '—'} />
                <LigneInfo libelle="Statut stock" valeur={fiche.statut_stock_effectif || fiche.produit?.statut_stock || '—'} />
                <LigneInfo
                  libelle="Disponibilité en stock"
                  valeur={
                    <View style={styles.valeurDroite}>
                      <Pastille
                        libelle={fiche.disponible ? `${fiche.stock_disponible ?? 'Disponible'}` : 'Non disponible'}
                        ton={fiche.disponible ? 'succes' : 'danger'}
                        style={styles.pastilleDroite}
                      />
                    </View>
                  }
                />
                <LigneInfo libelle="Statut QR code" valeur={fiche.produit?.codeQr?.statut || '—'} />
                <LigneInfo
                  libelle="Prix Dolibarr"
                  valeur={String(fiche.dolibarr?.price_ttc ?? fiche.dolibarr?.price ?? fiche.produit?.prix_indicatif ?? '—')}
                />
                <LigneInfo
                  libelle="Lot"
                  valeur={fiche.produit?.lotProduit?.code_lot || '—'}
                  derniere={!(fiche.dolibarr?.description || fiche.dolibarr?.note_public)}
                />
              </View>
              {(fiche.dolibarr?.description || fiche.dolibarr?.note_public) && (
                <View style={styles.descriptionBox}>
                  <Text style={styles.rowLabel}>Description Dolibarr</Text>
                  <Text style={styles.descriptionText}>
                    {fiche.dolibarr?.description || fiche.dolibarr?.note_public}
                  </Text>
                </View>
              )}
            </Carte>
          )}
        </SubscriptionBlockedGuard>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: couleurs.fond },
  hero: {
    backgroundColor: couleurs.encre,
    paddingHorizontal: espace.xl,
    paddingBottom: espace.xxl,
    borderBottomLeftRadius: rayon.xl + 6,
    borderBottomRightRadius: rayon.xl + 6,
    overflow: 'hidden',
    gap: espace.md,
  },
  heroLueur: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    right: -90,
    top: -70,
    backgroundColor: 'rgba(234, 88, 12, 0.22)',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: espace.md, marginBottom: espace.sm },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: couleurs.orange,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  avatarTexte: { color: couleurs.texteInverse, fontWeight: '800', fontSize: 15, letterSpacing: 0.5 },
  identite: { flex: 1, gap: 2 },
  headerBadgeText: { color: couleurs.orangeClair, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2 },
  userSub: { color: couleurs.texteInverse, fontSize: 16, fontWeight: '700' },
  logoutBtn: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: rayon.pilule,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  logoutText: { color: couleurs.texteInverseDoux, fontSize: 12.5, fontWeight: '700' },
  presse: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  title: { ...typo.affiche, fontSize: 24, lineHeight: 30, color: couleurs.texteInverse },

  container: { flexGrow: 1, paddingHorizontal: espace.lg, paddingTop: espace.xl, gap: espace.lg },
  label: typo.etiquette,
  searchRow: { flexDirection: 'row', gap: espace.sm, alignItems: 'stretch' },
  input: {
    flex: 1,
    minHeight: CIBLE_TACTILE,
    backgroundColor: couleurs.fond,
    borderWidth: 1,
    borderColor: couleurs.bordureForte,
    borderRadius: rayon.md,
    paddingHorizontal: 14,
    fontSize: 15,
    color: couleurs.texte,
  },
  searchBtn: { minHeight: CIBLE_TACTILE, borderRadius: rayon.md },
  cameraContainer: {
    height: 260,
    borderRadius: rayon.xl,
    overflow: 'hidden',
    backgroundColor: couleurs.encre,
    ...ombres.carte,
  },
  camera: { flex: 1 },
  feedbackCarte: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    backgroundColor: couleurs.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: couleurs.bordure,
    borderRadius: rayon.md,
    paddingHorizontal: espace.lg,
    paddingVertical: espace.md,
  },
  feedbackPoint: { width: 8, height: 8, borderRadius: 4, backgroundColor: couleurs.texteDesactive },
  feedbackPointActif: { backgroundColor: couleurs.orange },
  feedback: { flex: 1, fontSize: 14, lineHeight: 20, color: couleurs.texteSecondaire },
  resultCard: { gap: espace.sm },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: espace.sm },
  resultTitres: { flex: 1, gap: 2 },
  resultSurtitre: typo.surtitre,
  resultTitle: typo.titre,
  valeurDroite: { flex: 1, alignItems: 'flex-end' },
  pastilleDroite: { alignSelf: 'flex-end' },
  rowLabel: { fontSize: 13, color: couleurs.texteDiscret },
  descriptionBox: {
    gap: espace.xs,
    paddingTop: espace.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: couleurs.bordure,
  },
  descriptionText: { ...typo.corps, fontSize: 14, lineHeight: 21, color: couleurs.texteSecondaire },
});
