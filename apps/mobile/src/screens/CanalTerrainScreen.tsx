import { useEffect } from 'react';
import { useRouter, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getAgentTypeLabel } from '../services/auth.service';
import {
  estAgentTerrainPhaos,
  estProfilRevendeur,
} from '../navigation/roleRoutes';
import { useAuthStore } from '../store/auth.store';
import { couleurs, espace, ombres, rayon, typo } from '../theme';

interface CanalTerrainProps {
  titre: string;
  description: string;
  icone: string;
  route: Href;
  couleur: string;
}

const CANAUX_AGENT_TERRAIN: CanalTerrainProps[] = [
  {
    titre: 'Vente à revendeur',
    description:
      'Enregistrer une vente à un revendeur et générer automatiquement son compte et code PIN.',
    icone: '🏪',
    route: '/ventes/revendeur' as Href,
    couleur: couleurs.orange,
  },
  {
    titre: 'Vente à un client final (ménage)',
    description:
      'Sélectionner un ménage au statut « Non validée » et finaliser la vente.',
    icone: '🏠',
    route: '/ventes/menage-agent' as Href,
    couleur: couleurs.teal,
  },
  {
    titre: 'Distribution',
    description: 'Scanner un équipement et enregistrer une remise au bénéficiaire.',
    icone: '📦',
    route: '/distributions/new' as Href,
    couleur: couleurs.info,
  },
];

/**
 * Écran de choix de canal pour les Agents Terrain simples.
 * Les profils Revendeur sont redirigés directement vers /ventes/client-final.
 */
export function CanalTerrainScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const estRevendeur = estProfilRevendeur(
    user?.role?.nom,
    user?.type_agent,
    user?.sous_role,
  );
  const estPhaos = estAgentTerrainPhaos(
    user?.role?.nom,
    user?.type_agent,
    user?.sous_role,
  );
  const canauxVisibles: CanalTerrainProps[] = estPhaos
    ? [
        ...CANAUX_AGENT_TERRAIN,
        {
          titre: "Suivi d'usage SAV",
          description:
            'Évaluer la sensibilisation, l’utilisation/incident et la satisfaction client, vérifier la garantie et décider d’un retour ou d’un rebut.',
          icone: '⭐',
          route: '/sav/suivi-usage' as Href,
          couleur: couleurs.infoVif,
        },
      ]
    : CANAUX_AGENT_TERRAIN;

  useEffect(() => {
    if (estRevendeur) {
      router.replace('/ventes/client-final' as Href);
    }
  }, [estRevendeur, router]);

  const nomComplet =
    [user?.prenom, user?.nom].filter(Boolean).join(' ').trim() ||
    user?.nom_utilisateur ||
    'Agent terrain';

  async function handleLogout() {
    await logout();
    router.replace('/LoginScreen' as Href);
  }

  const initiales =
    nomComplet
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((mot) => mot[0]?.toUpperCase())
      .join('') || 'AT';

  return (
    <View style={styles.wrapper}>
      <View style={[styles.hero, { paddingTop: insets.top + espace.lg }]}>
        <View style={styles.heroLueur} pointerEvents="none" />
        <View style={styles.topBar}>
          <View style={styles.avatar}>
            <Text style={styles.avatarTexte}>{initiales}</Text>
          </View>
          <View style={styles.roleInfo}>
            <Text style={styles.badgeText} numberOfLines={1}>
              {getAgentTypeLabel(user?.type_agent).toUpperCase()} · ESPACE TERRAIN
            </Text>
            <Text style={styles.userName} numberOfLines={1}>
              {nomComplet}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Se déconnecter"
            onPress={() => void handleLogout()}
            hitSlop={8}
            style={({ pressed }) => [styles.logoutBtn, pressed && styles.cardPressed]}
          >
            <Text style={styles.logoutText}>Déconnexion</Text>
          </Pressable>
        </View>
        <Text style={styles.heroTitre}>Choisir un canal{'\n'}d’opération</Text>
        <Text style={styles.heroSousTitre}>
          Sélectionnez le flux à exécuter. Vous pourrez revenir ici à tout moment.
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + espace.xxl }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionLabel}>{canauxVisibles.length} canaux disponibles</Text>
        {canauxVisibles.map((canal) => (
          <Pressable
            key={canal.titre}
            accessibilityRole="button"
            accessibilityLabel={canal.titre}
            accessibilityHint={canal.description}
            onPress={() => router.push(canal.route)}
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
          >
            <View style={[styles.cardIconWrap, { backgroundColor: `${canal.couleur}14`, borderColor: `${canal.couleur}33` }]}>
              <Text style={styles.cardIcon}>{canal.icone}</Text>
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>{canal.titre}</Text>
              <Text style={styles.cardDescription}>{canal.description}</Text>
            </View>
            <View style={[styles.chevronWrap, { backgroundColor: canal.couleur }]}>
              <Text style={styles.chevron}>›</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export default CanalTerrainScreen;

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: couleurs.fond },
  hero: {
    backgroundColor: couleurs.encre,
    paddingHorizontal: espace.xl,
    paddingBottom: espace.xxxl,
    borderBottomLeftRadius: rayon.xl + 6,
    borderBottomRightRadius: rayon.xl + 6,
    overflow: 'hidden',
    gap: espace.sm,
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    marginBottom: espace.xl,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: couleurs.orange,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  avatarTexte: { color: couleurs.texteInverse, fontWeight: '800', fontSize: 15, letterSpacing: 0.5 },
  roleInfo: { flex: 1, gap: 2 },
  badgeText: { color: couleurs.orangeClair, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2 },
  userName: { color: couleurs.texteInverse, fontSize: 16, fontWeight: '700' },
  logoutBtn: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: rayon.pilule,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  logoutText: { color: '#E2E8F0', fontSize: 12.5, fontWeight: '700' },
  heroTitre: { ...typo.affiche, color: couleurs.texteInverse },
  heroSousTitre: { fontSize: 14, lineHeight: 20, color: couleurs.texteInverseDoux },
  content: { paddingHorizontal: espace.lg, paddingTop: espace.xl, gap: espace.md },
  sectionLabel: { ...typo.surtitre, color: couleurs.texteDiscret, marginLeft: espace.xs },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md + 2,
    backgroundColor: couleurs.surface,
    borderRadius: rayon.lg + 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: couleurs.bordure,
    padding: espace.lg,
    minHeight: 88,
    ...ombres.carte,
  },
  cardPressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  cardIconWrap: {
    width: 52,
    height: 52,
    borderRadius: rayon.md + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardIcon: { fontSize: 24 },
  cardBody: { flex: 1, gap: 4 },
  cardTitle: { ...typo.sousTitre },
  cardDescription: { fontSize: 13, color: couleurs.texteDiscret, lineHeight: 18 },
  chevronWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevron: { color: couleurs.texteInverse, fontSize: 20, fontWeight: '600', lineHeight: 22, marginLeft: 2 },
});
