import { useEffect, useState } from 'react';

/** Cache des noms de lieux déjà résolus (clé : coordonnées arrondies à ~10 m). */
const cacheLieux = new Map<string, Promise<string | null>>();

/**
 * Géocodage inverse OpenStreetMap (Nominatim) : nom de l'endroit (quartier /
 * village, ville, région) correspondant à des coordonnées GPS.
 */
export function resoudreNomLieu(
  latitude: number,
  longitude: number,
): Promise<string | null> {
  const cle = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
  const existant = cacheLieux.get(cle);
  if (existant) return existant;

  const url =
    'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&accept-language=fr' +
    `&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`;
  const requete = fetch(url, { headers: { Accept: 'application/json' } })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Géocodage indisponible (${response.status}).`);
      const body = (await response.json()) as {
        display_name?: string;
        address?: Record<string, string | undefined>;
      };
      const a = body.address ?? {};
      const localite = a.suburb ?? a.neighbourhood ?? a.quarter ?? a.village ?? a.hamlet;
      const ville = a.city ?? a.town ?? a.municipality ?? a.county;
      const region = a.state ?? a.region;
      const morceaux = Array.from(new Set([localite, ville, region].filter(Boolean)));
      return morceaux.length ? morceaux.join(', ') : body.display_name ?? null;
    })
    .catch((erreur: unknown) => {
      // Échec : on retire du cache pour pouvoir réessayer plus tard.
      cacheLieux.delete(cle);
      throw erreur;
    });
  cacheLieux.set(cle, requete);
  return requete;
}

/** Nom du lieu correspondant aux coordonnées GPS, résolu automatiquement. */
export default function LieuGps({
  latitude,
  longitude,
  mention = true,
}: {
  latitude: number | null | undefined;
  longitude: number | null | undefined;
  /** Affiche « (d'après la position GPS) » après le nom. */
  mention?: boolean;
}) {
  const [etat, setEtat] = useState<{
    chargement: boolean;
    nom: string | null;
    erreur: boolean;
  }>({ chargement: false, nom: null, erreur: false });

  const positionnable =
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude);

  useEffect(() => {
    if (!positionnable) return;
    let actif = true;
    setEtat({ chargement: true, nom: null, erreur: false });
    resoudreNomLieu(latitude as number, longitude as number)
      .then((nom) => {
        if (actif) setEtat({ chargement: false, nom, erreur: false });
      })
      .catch(() => {
        if (actif) setEtat({ chargement: false, nom: null, erreur: true });
      });
    return () => {
      actif = false;
    };
  }, [latitude, longitude, positionnable]);

  if (!positionnable) return <>—</>;
  if (etat.chargement) {
    return <span className="cell-secondary">Identification du lieu…</span>;
  }
  if (etat.erreur || !etat.nom) {
    return <span className="cell-secondary">Lieu non identifié à partir du GPS</span>;
  }
  return (
    <>
      {etat.nom}
      {mention && (
        <span className="cell-secondary" style={{ fontSize: 12 }}>
          {' '}(d’après la position GPS)
        </span>
      )}
    </>
  );
}
