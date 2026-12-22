import { useEffect, useMemo, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { produitsApi, COULEURS_MOUVEMENT, LIBELLES_INCIDENT, type ProduitDetails, type ProductHistoryEvent } from '../services/produits.api';
import ProductHistoryTimeline from '../components/ProductHistoryTimeline';
import { useAuthStore } from '../store/auth.store';
import { SubscriptionBlockedBanner } from '../components/SubscriptionBlockedBanner';
import { SkeletonChronologie, SkeletonFiche } from '../components/ui/Skeleton';
import { Bouton } from '../components/ui/Bouton';
import { Bandeau, Carte, LigneInfo, Pastille } from '../components/ui/Elements';
import { CIBLE_TACTILE, couleurs, espace, ombres, rayon, typo } from '../theme';

const ICONE_FOYER = require('../../assets/icones/icons8-foyer-48.png');

const MESSAGE_ACCES_REFUSE = 'Accès refusé : produit rattaché à une autre organisation';

interface ProduitDetailScreenProps {
  route?: { params?: { id?: string; produitId?: string } };
}

export default function ProduitDetailScreen({ route }: ProduitDetailScreenProps = {}) {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const produitId = id || route?.params?.id || route?.params?.produitId || '';
  const [produit, setProduit] = useState<ProduitDetails | null>(null);
  const [erreur, setErreur] = useState('');
  const [historique, setHistorique] = useState<ProductHistoryEvent[]>([]);
  const [historiqueEnCours, setHistoriqueEnCours] = useState(true);
  const [erreurHistorique, setErreurHistorique] = useState('');
  const [historiqueOuvert, setHistoriqueOuvert] = useState(false);
  const subscriptionBlocked = useAuthStore((s) => s.subscriptionBlocked);
  const subscriptionBlockedMessage = useAuthStore((s) => s.subscriptionBlockedMessage);
  const clearSubscriptionBlocked = useAuthStore((s) => s.clearSubscriptionBlocked);

  useEffect(() => {
    if (subscriptionBlocked) {
      setHistoriqueEnCours(false);
      return;
    }
    let actif = true;
    setProduit(null);
    setErreur('');
    setHistorique([]);
    setHistoriqueEnCours(true);
    setErreurHistorique('');
    produitsApi.obtenir(produitId)
      .then((fiche) => { if (actif) setProduit(fiche); })
      .catch((e: Error) => { if (actif) setErreur(e.message === MESSAGE_ACCES_REFUSE ? MESSAGE_ACCES_REFUSE : e.message); });
    produitsApi.obtenirHistorique(produitId)
      .then((events) => { if (actif) setHistorique(events); })
      .catch((e: Error) => { if (actif) setErreurHistorique(e.message); })
      .finally(() => { if (actif) setHistoriqueEnCours(false); });
    return () => { actif = false; };
  }, [produitId, subscriptionBlocked]);

  const preuves = useMemo(() => historique.flatMap((event) => event.preuves), [historique]);
  if (subscriptionBlocked) {
    return (
      <View style={styles.blocage}>
        <SubscriptionBlockedBanner
          blocked={subscriptionBlocked}
          message={subscriptionBlockedMessage ?? undefined}
          onRetry={clearSubscriptionBlocked}
        />
      </View>
    );
  }
  if (erreur) return <View style={styles.center}>
    <Bandeau ton="danger" titre="Fiche indisponible" message={erreur} style={styles.erreurBandeau} />
    <Bouton titre="Retour au scan" variante="secondaire" icone="‹" pleineLargeur onPress={() => router.replace('/products/scan')} />
  </View>;
  if (!produit) return <ScrollView style={styles.ecran} contentContainerStyle={styles.chargement}>
    <SkeletonFiche champs={7} libelle="Chargement de la fiche produit" />
    <View style={styles.chargementHistorique}><SkeletonChronologie etapes={3} libelle="Chargement de l’historique" /></View>
  </ScrollView>;

  const statut = (produit.statut_stock || 'Non renseigné').toLowerCase();
  const actionLabel = statut === 'distribue'
    ? 'Scanner un autre produit'
    : 'Scanner pour vérifier le stock';
  const situation = produit.situation;
  const mouvement = situation?.dernier_mouvement;

  return <ScrollView style={styles.ecran} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
    {/* En-tête « hero » : identité de l'équipement */}
    <View style={styles.hero}>
      <View style={styles.heroLueur} pointerEvents="none" />
      <View style={styles.heroHaut}>
        <View style={styles.foyerCercle}>
          <Image source={ICONE_FOYER} style={styles.foyerIcon} accessibilityIgnoresInvertColors accessibilityElementsHidden importantForAccessibility="no" />
        </View>
        <Text accessibilityRole="header" style={styles.title}>Fiche équipement</Text>
      </View>
      <Text style={styles.serialLabel}>Numéro de série</Text>
      <Text selectable style={styles.serial} numberOfLines={2}>{produit.numero_serie}</Text>
      <Text style={styles.model} numberOfLines={2}>{produit.modele}</Text>
      <Pastille libelle={produit.statut_stock || 'Statut inconnu'} ton="info" style={styles.status} />
    </View>

    <Bouton titre={actionLabel} icone="⌖" pleineLargeur onPress={() => router.push('/products/scan')} />

    {produit.dolibarr_indisponible && <Bandeau
      ton="alerte"
      message={produit.message_information || 'Dolibarr indisponible ou non synchronisé. Les informations locales sont affichées.'}
    />}

    <Text accessibilityRole="header" style={styles.sectionTitle}>Informations clés</Text>
    <Carte style={styles.carteInfos}>
      <LigneInfo libelle="Localisation / lot" valeur={produit.lotProduit?.code_lot || produit.reference_lot || 'Non renseigné'} />
      <LigneInfo libelle="Catégorie" valeur={produit.categorie || 'Non renseignée'} />
      <LigneInfo libelle="Conformité" valeur={produit.statut_conformite || 'Non renseignée'} />
      <LigneInfo libelle="Libellé commercial" valeur={produit.donnees_commerciales.libelle || 'Non synchronisé'} />
      <LigneInfo
        libelle="Prix de référence"
        valeur={String(produit.donnees_commerciales.prix_reference ?? 'Non renseigné')}
        derniere={!produit.donnees_commerciales.description && !produit.codeQr?.code}
      />
      {!!produit.codeQr?.code && <LigneInfo libelle="Code QR" valeur={produit.codeQr.code} derniere={!produit.donnees_commerciales.description} />}
      {!!produit.donnees_commerciales.description && <View style={styles.blocTexte}>
        <Text style={styles.label}>Description</Text>
        <Text style={styles.texteLong}>{produit.donnees_commerciales.description}</Text>
      </View>}
    </Carte>

    {situation && <>
      <Text accessibilityRole="header" style={styles.sectionTitle}>Situation actuelle</Text>
      <Carte style={styles.carteInfos}>
        <LigneInfo libelle="Bénéficiaire actuel" valeur={situation.possesseur ? `${situation.possesseur.nom} (${situation.possesseur.type})` : 'Aucun (stock PHAOS / retourné / rebut)'} />
        <LigneInfo libelle="Dernier mouvement" valeur={mouvement ? (() => {
          const c = COULEURS_MOUVEMENT[mouvement.type] ?? { bg: couleurs.surfaceDouce, border: couleurs.bordureForte, text: couleurs.encreBordure };
          return <View style={styles.mouvement}>
            <View style={[styles.mouvementPuce, { backgroundColor: c.bg, borderColor: c.border }]}>
              <Text style={[styles.mouvementTexte, { color: c.text }]} numberOfLines={1}>{mouvement.type}</Text>
            </View>
            <Text style={styles.mouvementDate}>{new Date(mouvement.date).toLocaleDateString('fr-FR')}</Text>
          </View>;
        })() : 'Aucun mouvement'} />
        {!!mouvement && <LigneInfo libelle="Responsable du mouvement" valeur={`${mouvement.responsable ?? 'Non renseigné'} — ${mouvement.fonction_responsable}`} />}
        <LigneInfo derniere libelle="Garantie" valeur={situation.garantie ? `${situation.garantie.statut === 'actif' ? 'Active' : 'Expirée'} · ${Math.round(situation.garantie.pourcentage_restant)} % restant · expire le ${new Date(situation.garantie.date_expiration).toLocaleDateString('fr-FR')}` : mouvement?.type === 'Rebut' ? 'Sans garantie — produit rebuté' : mouvement?.type === 'Retour' ? 'Sans garantie — produit retourné' : 'Aucune garantie activée'} />
      </Carte>
      {!!situation.incident && <Bandeau
        ton="danger"
        titre="Incident signalé"
        message={`${(situation.incident.detail && LIBELLES_INCIDENT[situation.incident.detail]) || situation.incident.detail || 'Incident'} · ${new Date(situation.incident.date).toLocaleDateString('fr-FR')}`}
      />}
    </>}

    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: historiqueOuvert }}
      accessibilityLabel={historiqueOuvert ? 'Masquer l’historique et les preuves' : `Afficher l’historique et les preuves, ${historique.length} événement(s)`}
      style={({ pressed }) => [styles.historyToggle, pressed && styles.presse]}
      onPress={() => setHistoriqueOuvert((ouvert) => !ouvert)}
    >
      <View style={styles.historyTextes}>
        <Text style={styles.surtitre}>Traçabilité</Text>
        <Text style={styles.historyTitre}>Historique et preuves</Text>
      </View>
      <View style={styles.historyAction}>
        <Text style={styles.link}>{historiqueOuvert ? 'Masquer' : `Afficher (${historique.length})`}</Text>
        <Text style={styles.chevron}>{historiqueOuvert ? '▴' : '▾'}</Text>
      </View>
    </Pressable>
    {historiqueOuvert && <>
      {preuves.length > 0 && <Carte style={styles.proofs}>
        <Text style={styles.label}>Pièces justificatives</Text>
        {preuves.map((preuve) => <Pressable
          key={preuve.id}
          accessibilityRole="link"
          accessibilityLabel={`${preuve.type_source}, ouvrir le document`}
          style={({ pressed }) => [styles.preuve, pressed && styles.presse]}
          onPress={() => void Linking.openURL(preuve.url_fichier)}
        >
          <View style={styles.preuveIcone}><Text style={styles.preuveIconeTexte}>⎙</Text></View>
          <Text style={styles.preuveTexte} numberOfLines={1}>{preuve.type_source} · Ouvrir le document</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>)}
      </Carte>}
      <ProductHistoryTimeline evenements={historique} chargement={historiqueEnCours} erreur={erreurHistorique} />
    </>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: couleurs.fond },
  blocage: { flex: 1, padding: espace.lg, backgroundColor: couleurs.fond },
  container: { padding: espace.lg, paddingBottom: espace.xxxl, gap: espace.md },
  chargement: { paddingBottom: espace.xxxl },
  chargementHistorique: { paddingHorizontal: espace.lg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'stretch', padding: espace.xxl, gap: espace.lg, backgroundColor: couleurs.fond },
  erreurBandeau: { alignSelf: 'stretch' },

  hero: {
    backgroundColor: couleurs.encre,
    borderRadius: rayon.xl,
    padding: espace.xl,
    gap: espace.xs,
    overflow: 'hidden',
    ...ombres.elevee,
  },
  heroLueur: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    right: -80,
    top: -90,
    backgroundColor: 'rgba(234, 88, 12, 0.22)',
  },
  heroHaut: { flexDirection: 'row', alignItems: 'center', gap: espace.md, marginBottom: espace.md },
  foyerCercle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: couleurs.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: couleurs.orangeClair,
  },
  foyerIcon: { width: 32, height: 32 },
  title: { ...typo.surtitre, color: couleurs.orangeClair, flex: 1 },
  serialLabel: { fontSize: 12, color: couleurs.texteInverseDoux, letterSpacing: 0.3 },
  serial: { ...typo.affiche, fontSize: 26, color: couleurs.texteInverse },
  model: { fontSize: 15, lineHeight: 21, color: couleurs.texteInverseDoux },
  status: { marginTop: espace.sm },

  sectionTitle: { ...typo.surtitre, color: couleurs.texteDiscret, marginTop: espace.md, marginLeft: espace.xs },
  carteInfos: { paddingVertical: espace.xs, gap: 0 },
  label: { ...typo.etiquette, fontSize: 12, color: couleurs.texteDiscret },
  blocTexte: { paddingVertical: espace.md, gap: espace.xs },
  texteLong: { ...typo.corps, fontSize: 14, lineHeight: 21, color: couleurs.texteSecondaire },

  mouvement: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: espace.sm },
  mouvementPuce: { borderWidth: 1, borderRadius: rayon.pilule, paddingHorizontal: 10, paddingVertical: 3 },
  mouvementTexte: { fontWeight: '700', fontSize: 12.5 },
  mouvementDate: { fontSize: 12.5, color: couleurs.texteDiscret },

  historyToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: CIBLE_TACTILE + 16,
    marginTop: espace.md,
    paddingHorizontal: espace.lg,
    paddingVertical: espace.md,
    borderRadius: rayon.lg,
    backgroundColor: couleurs.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: couleurs.bordure,
    ...ombres.douce,
  },
  historyTextes: { flex: 1, gap: 2 },
  surtitre: typo.surtitre,
  historyTitre: typo.sousTitre,
  historyAction: { flexDirection: 'row', alignItems: 'center', gap: espace.xs },
  link: { color: couleurs.orange, fontWeight: '700', fontSize: 13 },
  chevron: { color: couleurs.orange, fontSize: 16, fontWeight: '700' },
  presse: { opacity: 0.88, transform: [{ scale: 0.985 }] },

  proofs: { gap: espace.xs },
  preuve: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.md,
    minHeight: CIBLE_TACTILE,
    paddingVertical: espace.xs,
  },
  preuveIcone: {
    width: 34,
    height: 34,
    borderRadius: rayon.sm,
    backgroundColor: couleurs.orangeLueur,
    borderWidth: 1,
    borderColor: couleurs.orangePale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preuveIconeTexte: { color: couleurs.orange, fontSize: 15, fontWeight: '700' },
  preuveTexte: { flex: 1, fontSize: 14, fontWeight: '600', color: couleurs.texte },
});
