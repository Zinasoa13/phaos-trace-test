import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { savApi, type InfosGarantieProduit } from '../../services/sav.api';
import { Bandeau } from '../ui/Elements';
import { couleurs, espace, rayon, tons, typo } from '../../theme';

/** Délai avant vérification, pour ne pas interroger l'API à chaque frappe. */
const DELAI_VERIFICATION_MS = 600;

function formaterDate(valeur: string): string {
  const date = new Date(valeur);
  if (Number.isNaN(date.getTime())) return valeur;
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Vérifie automatiquement le numéro de série saisi et affiche le produit et
 * les informations de garantie récupérées en base.
 */
export function InfosGarantie({ numeroSerie }: { numeroSerie: string }) {
  const [infos, setInfos] = useState<InfosGarantieProduit | null>(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    const numero = numeroSerie.trim();
    setInfos(null);
    setErreur(null);
    if (numero.length < 3) {
      setChargement(false);
      return;
    }

    let actif = true;
    setChargement(true);
    const minuterie = setTimeout(() => {
      savApi
        .obtenirGarantieParNumeroSerie(numero)
        .then((resultat) => {
          if (actif) setInfos(resultat);
        })
        .catch((err: unknown) => {
          if (actif) {
            setErreur(
              err instanceof Error
                ? err.message
                : 'Vérification de la garantie impossible.',
            );
          }
        })
        .finally(() => {
          if (actif) setChargement(false);
        });
    }, DELAI_VERIFICATION_MS);

    return () => {
      actif = false;
      clearTimeout(minuterie);
    };
  }, [numeroSerie]);

  if (numeroSerie.trim().length < 3) return null;

  if (chargement) {
    return (
      <View
        style={[styles.box, styles.boxNeutre]}
        accessibilityRole="progressbar"
        accessibilityLabel="Vérification de la garantie"
      >
        <View style={styles.ligneChargement}>
          <ActivityIndicator size="small" color={couleurs.orange} />
          <Text style={styles.texteNeutre}>Vérification de la garantie…</Text>
        </View>
      </View>
    );
  }

  if (erreur) {
    return <Bandeau ton="danger" message={erreur} />;
  }

  if (!infos) return null;

  const { produit, garantie } = infos;
  const active = garantie?.statut === 'actif';
  const beneficiaire =
    garantie?.beneficiaire?.anarana_sy_fanampiny_loham_pianakaviana ||
    garantie?.beneficiaire?.nom_chef_menage ||
    null;
  const pourcentage = garantie
    ? Math.max(0, Math.min(100, Math.round(garantie.pourcentage_restant)))
    : 0;

  return (
    <View
      style={[
        styles.box,
        !garantie ? styles.boxNeutre : active ? styles.boxActive : styles.boxExpiree,
      ]}
    >
      <Text style={styles.surtitre}>Garantie produit</Text>
      <Text style={styles.titre} numberOfLines={2}>
        Produit {produit.numero_serie}
        {produit.modele ? ` — ${produit.modele}` : ''}
      </Text>
      {!garantie ? (
        <Text style={styles.texteNeutre}>
          {infos.rebute
            ? 'Produit mis au rebut : plus de suivi de garantie.'
            : infos.retourne
              ? 'Produit retourné : garantie effacée jusqu’à sa prochaine distribution ou vente.'
              : 'Aucune garantie activée pour ce produit.'}
        </Text>
      ) : (
        <>
          <Text style={active ? styles.statutActif : styles.statutExpire}>
            Garantie {active ? 'active' : 'expirée'} ·{' '}
            {Math.round(garantie.pourcentage_restant)} % restant
          </Text>
          <View
            style={styles.jauge}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: pourcentage }}
          >
            <View
              style={[
                styles.jaugeRemplie,
                active ? styles.jaugeActive : styles.jaugeExpiree,
                { width: `${pourcentage}%` },
              ]}
            />
          </View>
          <Text style={styles.ligne}>
            Activée le {formaterDate(garantie.date_activation)} · expire le{' '}
            {formaterDate(garantie.date_expiration)}
          </Text>
          {beneficiaire ? (
            <Text style={styles.ligne} numberOfLines={2}>
              Bénéficiaire : <Text style={styles.ligneForte}>{beneficiaire}</Text>
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: rayon.md,
    paddingVertical: espace.md,
    paddingHorizontal: espace.md + 2,
    gap: espace.xs + 2,
  },
  boxNeutre: { backgroundColor: tons.neutre.fond, borderColor: tons.neutre.bordure },
  boxActive: { backgroundColor: tons.succes.fond, borderColor: tons.succes.bordure },
  boxExpiree: { backgroundColor: tons.alerte.fond, borderColor: tons.alerte.bordure },
  ligneChargement: { flexDirection: 'row', alignItems: 'center', gap: espace.sm },
  surtitre: { ...typo.surtitre, color: couleurs.texteDiscret, fontSize: 10, letterSpacing: 1.2 },
  titre: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: couleurs.texte },
  statutActif: { fontSize: 13, fontWeight: '700', color: couleurs.succes },
  statutExpire: { fontSize: 13, fontWeight: '700', color: couleurs.alerte },
  jauge: {
    height: 6,
    borderRadius: rayon.pilule,
    backgroundColor: couleurs.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: couleurs.bordure,
    overflow: 'hidden',
  },
  jaugeRemplie: { height: '100%', borderRadius: rayon.pilule },
  jaugeActive: { backgroundColor: couleurs.succes },
  jaugeExpiree: { backgroundColor: couleurs.alerte },
  ligne: { fontSize: 12.5, lineHeight: 18, color: couleurs.texteSecondaire },
  ligneForte: { fontWeight: '700', color: couleurs.texte },
  texteNeutre: { fontSize: 12.5, lineHeight: 18, color: couleurs.texteSecondaire },
});
