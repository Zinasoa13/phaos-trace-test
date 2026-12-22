import { useEffect, useState, type FormEvent } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import { MAP_CONFIG } from '../../config/map.config';
import { iconePin } from '../cartographie/iconePin';
import {
  produitsApi,
  type CartographieFiltres,
  type PointTrajetProduit,
  type TrajetProduit,
} from '../../services/produits.api';

interface CarteTrajetProduitProps {
  produitId: string;
}

const stylesMarqueurs = {
  entrepot: { couleur: MAP_CONFIG.couleursMarqueurs.entrepot, symbole: 'E', nom: 'Entrepôt d’origine' },
  distribution: { couleur: MAP_CONFIG.couleursMarqueurs.distribution, symbole: 'D', nom: 'Distribution finale' },
} as const;

function creerIcone(nature: PointTrajetProduit['nature']) {
  const style = stylesMarqueurs[nature];
  return iconePin(style.couleur, { taille: 40, symbole: style.symbole });
}

function AjusterCadrage({ points }: { points: PointTrajetProduit[] }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) {
      map.setView([points[0].latitude, points[0].longitude], Math.max(map.getZoom(), MAP_CONFIG.zoomDefaut));
      return;
    }
    const bounds = L.latLngBounds(points.map((point) => [point.latitude, point.longitude] as [number, number]));
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
  }, [map, points]);
  return null;
}

function dateLocale(date: string | null) {
  return date ? new Date(date).toLocaleString('fr-FR') : '—';
}

export default function CarteTrajetProduit({ produitId }: CarteTrajetProduitProps) {
  const [trajet, setTrajet] = useState<TrajetProduit | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [filtres, setFiltres] = useState<CartographieFiltres>({});
  const [formulaire, setFormulaire] = useState({ entrepriseId: '', statut: '', modele: '', dateDebut: '', dateFin: '' });

  useEffect(() => {
    let actif = true;
    setChargement(true);
    setErreur('');
    produitsApi.obtenirTrajet(produitId, filtres)
      .then((reponse) => { if (actif) setTrajet(reponse); })
      .catch((e: Error) => { if (actif) setErreur(e.message || 'Impossible de charger la carte du produit.'); })
      .finally(() => { if (actif) setChargement(false); });
    return () => { actif = false; };
  }, [produitId, filtres]);

  function appliquerFiltres(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prochains: CartographieFiltres = {};
    for (const [cle, valeur] of Object.entries(formulaire)) {
      const propre = valeur.trim();
      if (propre) prochains[cle as keyof CartographieFiltres] = propre;
    }
    setFiltres(prochains);
  }

  function effacerFiltres() {
    setFormulaire({ entrepriseId: '', statut: '', modele: '', dateDebut: '', dateFin: '' });
    setFiltres({});
  }

  if (chargement && !trajet) return <p className="mt-8 text-sm text-slate-500">Chargement de la carte du parcours…</p>;
  if (erreur && !trajet) return <p role="alert" className="mt-8 text-sm text-rose-700">{erreur}</p>;
  if (!trajet || (trajet.points.length === 0 && Object.keys(filtres).length === 0)) return null;

  const positions = trajet.points.map((point) => [point.latitude, point.longitude] as [number, number]);

  return <section className="mt-8 space-y-4" aria-labelledby="carte-trajet-titre">
    <div>
      <h2 id="carte-trajet-titre" className="text-xl font-semibold">Parcours géographique</h2>
      <p className="mt-1 text-sm text-slate-600">Trajet du produit {trajet.numeroSerie} et indicateurs territoriaux associés.</p>
    </div>

    <form onSubmit={appliquerFiltres} className="grid grid-cols-1 gap-3 rounded-xl border bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5">
      <label className="text-sm font-medium">Entreprise
        <input value={formulaire.entrepriseId} onChange={(e) => setFormulaire({ ...formulaire, entrepriseId: e.target.value })}
          placeholder="Identifiant entreprise" className="mt-1 w-full rounded-md border bg-white px-3 py-2 font-normal" />
      </label>
      <label className="text-sm font-medium">Statut
        <select value={formulaire.statut} onChange={(e) => setFormulaire({ ...formulaire, statut: e.target.value })} className="mt-1 w-full rounded-md border bg-white px-3 py-2 font-normal">
          <option value="">Tous</option><option value="en_attente">En attente</option><option value="en_stock">En stock</option>
          <option value="distribue">Distribué</option><option value="reforme">Réformé</option>
        </select>
      </label>
      <label className="text-sm font-medium">Modèle
        <input value={formulaire.modele} onChange={(e) => setFormulaire({ ...formulaire, modele: e.target.value })}
          placeholder="Tous les modèles" className="mt-1 w-full rounded-md border bg-white px-3 py-2 font-normal" />
      </label>
      <label className="text-sm font-medium">Depuis
        <input type="date" value={formulaire.dateDebut} onChange={(e) => setFormulaire({ ...formulaire, dateDebut: e.target.value })}
          className="mt-1 w-full rounded-md border bg-white px-3 py-2 font-normal" />
      </label>
      <label className="text-sm font-medium">Jusqu’au
        <input type="date" value={formulaire.dateFin} onChange={(e) => setFormulaire({ ...formulaire, dateFin: e.target.value })}
          className="mt-1 w-full rounded-md border bg-white px-3 py-2 font-normal" />
      </label>
      <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-5">
        <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">Appliquer les filtres</button>
        <button type="button" onClick={effacerFiltres} className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">Réinitialiser</button>
        {chargement && <span className="self-center text-sm text-slate-500">Mise à jour…</span>}
        {erreur && <span role="alert" className="self-center text-sm text-rose-700">{erreur}</span>}
      </div>
    </form>

    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="rounded-lg border p-3"><span className="block text-xs text-slate-500">Passages</span><strong>{trajet.agregats.nombrePoints}</strong></div>
      <div className="rounded-lg border p-3"><span className="block text-xs text-slate-500">Distance estimée</span><strong>{trajet.agregats.distanceKm} km</strong></div>
      <div className="rounded-lg border p-3"><span className="block text-xs text-slate-500">Anomalies</span><strong>{trajet.agregats.nombreAnomalies}</strong></div>
      <div className="rounded-lg border p-3"><span className="block text-xs text-slate-500">Territoires</span><strong>{trajet.agregats.parTerritoire.length}</strong></div>
    </div>

    {trajet.points.length ? <>
      <div className="flex flex-wrap gap-4 text-xs text-slate-700" aria-label="Légende des marqueurs">
        {Object.entries(stylesMarqueurs).map(([nature, style]) => <span key={nature} className="inline-flex items-center gap-2">
          <i className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: style.couleur }} />{style.nom}
        </span>)}
        <span className="inline-flex items-center gap-2"><i className="inline-block h-1 w-4" style={{ backgroundColor: MAP_CONFIG.couleurTrajet }} />Trajet chronologique</span>
      </div>
      <div className="overflow-hidden rounded-xl border shadow-sm">
        <MapContainer center={positions[0] || MAP_CONFIG.centerFallback} zoom={MAP_CONFIG.zoomDefaut} maxZoom={MAP_CONFIG.zoomMax}
          scrollWheelZoom style={{ height: 430, width: '100%' }}>
          <TileLayer url={MAP_CONFIG.tileUrl} attribution={MAP_CONFIG.attribution} maxZoom={MAP_CONFIG.zoomMax} />
          <AjusterCadrage points={trajet.points} />
          <Polyline positions={positions} pathOptions={{ color: MAP_CONFIG.couleurTrajet, weight: 4, opacity: 0.75 }} />
          {trajet.points.map((point, index) => <Marker key={point.id} position={[point.latitude, point.longitude]} icon={creerIcone(point.nature)}>
            <Popup>
              <div className="min-w-48 space-y-1 text-sm">
                <strong>{point.evenement}</strong>
                <p>{dateLocale(point.horodatage)}</p>
                <p>Responsable : {point.responsable || 'Non renseigné'}</p>
                <p>Lieu : {point.lieu || 'Non renseigné'}</p>
                <p>Statut : {point.statut || 'Non renseigné'}</p>
                <p>Étape {index + 1}/{trajet.points.length} · {point.indicateursTerritoriaux.passagesLieu} passage(s) ici</p>
                <p>Anomalies sur ce lieu : {point.indicateursTerritoriaux.anomaliesLieu}</p>
              </div>
            </Popup>
          </Marker>)}
        </MapContainer>
      </div>
      <div className="overflow-x-auto rounded-xl border">
        <table className="min-w-full text-left text-sm">
          <caption className="px-4 py-3 text-left font-semibold">Agrégats par territoire</caption>
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">Lieu</th><th className="px-4 py-2">Passages</th><th className="px-4 py-2">Anomalies</th><th className="px-4 py-2">Dernier passage</th></tr></thead>
          <tbody>{trajet.agregats.parTerritoire.map((territoire) => <tr key={territoire.lieu} className="border-t">
            <td className="px-4 py-2">{territoire.lieu}</td><td className="px-4 py-2">{territoire.passages}</td>
            <td className="px-4 py-2">{territoire.anomalies}</td><td className="px-4 py-2">{dateLocale(territoire.dernierPassage)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </> : <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Aucun point GPS ne correspond à ces filtres.</p>}
  </section>;
}
