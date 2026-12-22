import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import { iconePin } from '../cartographie/iconePin';
import { Lock, MapPin, Package, RefreshCw, Search, Store } from 'lucide-react';
import { authenticatedFetch, readApiError } from '../../services/api-client';
import { useAuthStore } from '../../store/auth.store';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export interface PointDeVenteItem {
  id: string;
  nom: string;
  code?: string;
  libelle_lieu?: string;
  region?: string | null;
  commune?: string | null;
  adresse?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  stock_disponible: number;
  nom_contact?: string | null;
  telephone_contact?: string | null;
  est_actif?: boolean;
}

/**
 * Tâche 1.6 — Cartographie interactive OpenStreetMap des points de vente / revendeurs
 * et niveaux de stock associés pour le Responsable entreprise (RESPONSABLE_ENTREPRISE).
 * Bascule automatiquement en vue verrouillée si `SUBSCRIPTION_EXPIRED` est levé.
 */
export const PointsDeVenteMap: React.FC = () => {
  const subscriptionExpired = useAuthStore((s) => s.subscriptionExpired);
  const subscriptionExpiredInfo = useAuthStore((s) => s.subscriptionExpiredInfo);

  const [points, setPoints] = useState<PointDeVenteItem[]>([]);
  const [selected, setSelected] = useState<PointDeVenteItem | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');

  const chargerPointsDeVente = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch(`${API_BASE}/api/v1/entrepots`, {
        method: 'GET',
      });
      if (!res.ok) {
        throw await readApiError(res);
      }
      const data = await res.json();
      const liste: PointDeVenteItem[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.data)
          ? data.data
          : [];
      setPoints(liste);
      if (liste.length > 0 && !selected) {
        setSelected(liste[0]);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger la cartographie des points de vente.',
      );
    } finally {
      setLoading(false);
    }
  }, [selected]);

  useEffect(() => {
    if (!subscriptionExpired) {
      void chargerPointsDeVente();
    }
  }, [subscriptionExpired]);

  const pointsFiltres = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return points;
    return points.filter((p) =>
      [p.nom, p.code, p.libelle_lieu, p.region, p.commune, p.nom_contact]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [points, search]);

  const pointsGeolocalises = useMemo(
    () =>
      pointsFiltres.filter(
        (p) =>
          typeof p.latitude === 'number' &&
          typeof p.longitude === 'number' &&
          !Number.isNaN(p.latitude) &&
          !Number.isNaN(p.longitude),
      ),
    [pointsFiltres],
  );

  const totalStock = useMemo(
    () => pointsFiltres.reduce((acc, p) => acc + Number(p.stock_disponible ?? 0), 0),
    [pointsFiltres],
  );

  if (subscriptionExpired) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-300 bg-red-50 p-6 text-red-900 shadow-sm"
      >
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-red-600 p-2 text-white">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold">
              Cartographie des points de vente verrouillée
            </h2>
            <p className="text-xs text-red-800">
              {subscriptionExpiredInfo?.message ??
                "Votre abonnement d'un mois est expiré ou inactif. Contactez le Superadmin pour réactiver votre accès."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Store className="h-5 w-5 text-orange-600" />
            Cartographie des points de vente & niveaux de stock
          </h2>
          <p className="text-xs text-slate-600">
            Répartition géographique des revendeurs, entrepôts et stocks disponibles (OpenStreetMap).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrer point de vente, région..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-orange-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void chargerPointsDeVente()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
        </div>
      </div>

      {/* Synthèse rapide des stocks */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Points de vente / Sites
          </div>
          <div className="mt-1 text-xl font-bold text-slate-900">
            {pointsFiltres.length}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 shadow-2xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Stock disponible cumulé
          </div>
          <div className="mt-1 text-xl font-bold text-emerald-900">
            {totalStock} unité(s)
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-xs text-red-800"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-8">
          <MapContainer
            center={[-18.8792, 47.5079]}
            zoom={6}
            style={{ height: 420, width: '100%' }}
          >
            <TileLayer
              attribution="© OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {pointsGeolocalises.map((p) => {
              const stock = Number(p.stock_disponible ?? 0);
              const color = stock > 10 ? '#16a34a' : stock > 0 ? '#f59e0b' : '#dc2626';
              return (
                <Marker
                  key={p.id}
                  position={[p.latitude as number, p.longitude as number]}
                  icon={iconePin(color, {
                    taille: Math.round(Math.min(44, Math.max(30, 30 + Math.sqrt(stock)))),
                    actif: selected?.id === p.id,
                  })}
                  eventHandlers={{ click: () => setSelected(p) }}
                >
                  <Popup>
                    <div className="text-xs space-y-1">
                      <div className="font-bold">{p.nom}</div>
                      <div>{p.libelle_lieu || p.region || 'Madagascar'}</div>
                      <div>
                        Stock disponible : <strong>{stock}</strong>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>

        <aside className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-4 space-y-3">
          <h3 className="flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
            <MapPin className="h-4 w-4 text-orange-600" />
            Détail du point de vente
          </h3>

          {selected ? (
            <div className="space-y-2.5 text-xs text-slate-700">
              <div>
                <div className="text-sm font-bold text-slate-900">{selected.nom}</div>
                <div className="text-slate-500">
                  {selected.code ? `Code ${selected.code} · ` : ''}
                  {selected.libelle_lieu ?? selected.region ?? 'Localisation enregistrée'}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-200/70">
                <div>
                  <span className="text-slate-500">Disponible</span>
                  <div className="text-base font-bold text-emerald-700">
                    {selected.stock_disponible ?? 0}
                  </div>
                </div>
              </div>
              {(selected.nom_contact || selected.telephone_contact) && (
                <div>
                  <span className="font-semibold">Responsable / Contact :</span>{' '}
                  {selected.nom_contact ?? '—'}{' '}
                  {selected.telephone_contact ? `(${selected.telephone_contact})` : ''}
                </div>
              )}
              {selected.adresse && (
                <div>
                  <span className="font-semibold">Adresse :</span> {selected.adresse}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Cliquez sur un marqueur de la carte ou sélectionnez un site ci-dessous.
            </p>
          )}

          <div className="border-t border-slate-100 pt-2">
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Liste des sites ({pointsFiltres.length})
            </div>
            <ul className="max-h-48 space-y-1 overflow-y-auto pr-1">
              {pointsFiltres.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(p)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      selected?.id === p.id
                        ? 'bg-orange-50 font-semibold text-orange-900 ring-1 ring-orange-200'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span className="truncate">{p.nom}</span>
                    <span className="ml-2 inline-flex shrink-0 items-center gap-1 font-bold text-slate-900">
                      <Package className="h-3 w-3 text-slate-400" />
                      {p.stock_disponible ?? 0}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </section>
  );
};

export default PointsDeVenteMap;
