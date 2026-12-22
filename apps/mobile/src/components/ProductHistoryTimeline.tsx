import { Linking, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ProductHistoryEvent } from '../services/produits.api';
import { SkeletonChronologie } from './ui/Skeleton';
import { Bandeau, EtatVide, Pastille } from './ui/Elements';
import { couleurs, espace, ombres, rayon, typo } from '../theme';

interface ProductHistoryTimelineProps {
  evenements: ProductHistoryEvent[];
  chargement?: boolean;
  erreur?: string;
}

const icones: Record<string, string> = {
  creation_produit: '📦',
  importation: '⬇️',
  generation_qr: '▦',
  activation_qr: '✓',
  distribution: '➜',
};

export default function ProductHistoryTimeline({
  evenements,
  chargement = false,
  erreur = '',
}: ProductHistoryTimelineProps) {
  if (chargement) return <SkeletonChronologie etapes={4} libelle="Chargement de l’historique des mouvements" />;
  if (erreur) return <Bandeau ton="danger" message={erreur} />;
  if (!evenements.length) return <EtatVide icone="◷" titre="Aucun événement de traçabilité enregistré." />;

  return <View style={styles.timeline}>
    {evenements.map((evenement, index) => {
      const premier = index === 0;
      return <View key={evenement.id} style={styles.item}>
        <View style={styles.axe}>
          <View style={[styles.icone, premier && styles.iconeActive]}>
            <Text style={styles.glyphe}>{icones[evenement.nature_evenement] || '•'}</Text>
          </View>
          {index < evenements.length - 1 && <View style={styles.ligne} />}
        </View>
        <View style={styles.carte}>
          <View style={styles.titreLigne}>
            <Text style={styles.titre} numberOfLines={2}>{evenement.libelle}</Text>
            {!!evenement.statut_resultant && <Pastille libelle={evenement.statut_resultant} ton="neutre" style={styles.badge} />}
          </View>
          <Text style={styles.date}>{new Date(evenement.horodatage).toLocaleString('fr-FR')}</Text>
          <View style={styles.metas}>
            <Text style={styles.meta}><Text style={styles.metaLibelle}>Acteur : </Text>{evenement.acteur_responsable || 'Non renseigné'}</Text>
            <Text style={styles.meta}><Text style={styles.metaLibelle}>Lieu : </Text>{evenement.localisation || 'Non renseigné'}</Text>
          </View>
          {!!evenement.description && <Text style={styles.description}>{evenement.description}</Text>}
          {!!evenement.preuves.length && <View style={styles.preuves}>
            {evenement.preuves.map((preuve) => <Pressable key={preuve.id} accessibilityRole="link"
              accessibilityLabel={`Ouvrir la pièce justificative, ${preuve.type_mime}`}
              onPress={() => void Linking.openURL(preuve.url_fichier)}
              style={({ pressed }) => [styles.preuve, pressed && styles.presse]}>
              {preuve.type_mime.startsWith('image/')
                ? <Image source={{ uri: preuve.url_fichier }} style={styles.apercu} />
                : <View style={[styles.apercu, styles.apercuDocument]}><Text style={styles.apercuTexte}>DOC</Text></View>}
              <Text style={styles.lienPreuve} numberOfLines={1}>Ouvrir{preuve.type_mime.startsWith('image/') ? ' la photo' : ' le document'}</Text>
            </Pressable>)}
          </View>}
        </View>
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  timeline: { gap: 0 },
  item: { flexDirection: 'row', alignItems: 'stretch', gap: espace.md },
  axe: { width: 36, alignItems: 'center' },
  icone: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: couleurs.bordureForte,
    backgroundColor: couleurs.surface,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
    ...ombres.douce,
  },
  iconeActive: { borderColor: couleurs.orange, backgroundColor: couleurs.orangeLueur },
  glyphe: { fontSize: 15, color: couleurs.encre, fontWeight: '700' },
  ligne: { position: 'absolute', top: 34, bottom: 0, width: 2, borderRadius: 1, backgroundColor: couleurs.bordure },
  carte: {
    flex: 1,
    marginBottom: espace.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: couleurs.bordure,
    borderRadius: rayon.lg,
    padding: espace.lg,
    backgroundColor: couleurs.surface,
    ...ombres.douce,
  },
  titreLigne: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: espace.sm },
  titre: { ...typo.corpsFort, flex: 1, fontWeight: '700' },
  badge: { flexShrink: 1, maxWidth: '50%' },
  date: { ...typo.legende, fontSize: 12, marginTop: espace.xs },
  metas: { marginTop: espace.sm, gap: 3 },
  meta: { fontSize: 13, lineHeight: 18, color: couleurs.texte },
  metaLibelle: { color: couleurs.texteDiscret },
  description: {
    marginTop: espace.sm + 2,
    paddingTop: espace.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: couleurs.bordure,
    color: couleurs.texteSecondaire,
    fontSize: 13,
    lineHeight: 19,
  },
  preuves: { flexDirection: 'row', flexWrap: 'wrap', gap: espace.sm + 2, marginTop: espace.md },
  preuve: { width: 92, gap: espace.xs, minHeight: 48 },
  presse: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  apercu: {
    width: 88,
    height: 66,
    borderRadius: rayon.sm,
    backgroundColor: couleurs.surfaceDouce,
    borderWidth: 1,
    borderColor: couleurs.bordure,
  },
  apercuDocument: { alignItems: 'center', justifyContent: 'center' },
  apercuTexte: { color: couleurs.texteSecondaire, fontWeight: '800', letterSpacing: 1 },
  lienPreuve: { color: couleurs.orange, fontSize: 12, fontWeight: '700' },
});
