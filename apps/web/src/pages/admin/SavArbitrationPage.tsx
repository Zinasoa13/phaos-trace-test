import { useCallback, useEffect, useMemo, useState } from 'react';
import { MapPin, RefreshCw, ShieldAlert } from 'lucide-react';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import Badge from '../../components/ui/Badge';
import PageHeader from '../../components/ui/PageHeader';
import TablePagination from '../../components/ui/TablePagination';
import { usePagination } from '../../hooks/usePagination';
import { savService, type SuiviUsageItem } from '../../services/sav.service';

const LIBELLES_CONSTAT: Record<string, string> = {
  // Incidents
  casse: 'Casse',
  defaut_fabrication: 'Défaut de fabrication',
  inadaptation_marmites_locales: 'Inadaptation aux habitudes culinaires / marmites locales',
  poignee_desserree: 'Poignée desserrée',
  allumage_difficile: 'Allumage difficile',
  // Utilisation
  utilise_regulierement_partiellement: 'Utilisé régulièrement / partiellement',
  mauvaises_pratiques: "Mauvaises pratiques d'usage",
  jamais_utilise: 'Jamais utilisé',
};

const libelleConstat = (valeur?: string | null) =>
  valeur ? LIBELLES_CONSTAT[valeur] ?? valeur : '—';

const etoiles = (note: number) => '★'.repeat(Math.max(0, Math.min(5, note)));

/** Ménage : « code - nom » ; acheteur simple : « Acheteur · nom ». */
function libelleBeneficiaire(item: SuiviUsageItem): string {
  return item.type_beneficiaire === 'ACHETEUR'
    ? `Acheteur · ${item.nom_menage}`
    : `${item.id_menage} - ${item.nom_menage}`;
}

export default function SavArbitrationPage() {
  const [suivis, setSuivis] = useState<SuiviUsageItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filtreCategorie, setFiltreCategorie] = useState<'' | 'incident' | 'utilisation'>('');
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);

  const charger = useCallback(async () => {
    setLoading(true);
    setErreur(null);
    try {
      const data = await savService.listerSuivisUsage();
      setSuivis(data);
      setSelectedId((prev) =>
        prev && data.some((d) => d.id === prev) ? prev : (data[0]?.id ?? null),
      );
    } catch (err: unknown) {
      setErreur(
        err instanceof Error
          ? err.message
          : "Impossible de charger les fiches de suivi d'usage SAV.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  const suivisFiltres = useMemo(
    () => (filtreCategorie ? suivis.filter((s) => s.categorie_suivi === filtreCategorie) : suivis),
    [suivis, filtreCategorie],
  );

  const pagination = usePagination(suivisFiltres, { resetKey: filtreCategorie });

  const selected = useMemo(
    () => suivis.find((s) => s.id === selectedId) ?? null,
    [suivis, selectedId],
  );

  const estIncident = selected?.categorie_suivi === 'incident';

  return (
    <WorkspaceLayout tag="· PHAOS TRACE — Suivi d'usage SAV">
      <PageHeader
        title="Revue de suivi d'usage SAV"
        subtitle="Contrôlez la garantie (1 mois) et instruisez les incidents et suivis remontés du terrain."
      />

      <div className="card sav-filter">
        <select
          value={filtreCategorie}
          onChange={(e) => setFiltreCategorie(e.target.value as '' | 'incident' | 'utilisation')}
          aria-label="Filtrer par catégorie"
        >
          <option value="">Toutes les fiches ({suivis.length})</option>
          <option value="incident">Incidents uniquement</option>
          <option value="utilisation">Suivis d&apos;utilisation</option>
        </select>
        <button type="button" className="btn" onClick={() => void charger()} disabled={loading}>
          <RefreshCw size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
          {loading ? 'Actualisation…' : 'Actualiser'}
        </button>
      </div>

      {erreur && <div role="alert" className="section-error">{erreur}</div>}

      <div className="sav-layout">
        <section className="card sav-list" aria-label="Dossiers de suivi">
          <h2>Dossiers de suivi ({suivisFiltres.length})</h2>
          {loading && suivis.length === 0 ? (
            <p className="sub">Chargement…</p>
          ) : suivisFiltres.length === 0 ? (
            <p className="sub">Aucun dossier à afficher.</p>
          ) : (
            <>
              {pagination.pageItems.map((item) => {
                const incident = item.categorie_suivi === 'incident';
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="sav-item"
                    aria-pressed={item.id === selectedId}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <span className="sav-item__top">
                      <strong className="mono sav-item__serial">
                        {item.produit?.numero_serie ?? item.produit_id}
                      </strong>
                      <Badge tone={incident ? 'red' : 'blue'}>
                        {incident ? 'Incident' : 'Utilisation'}
                      </Badge>
                    </span>
                    <span className="sav-item__who">
                      {libelleBeneficiaire(item)}
                    </span>
                    <span className="sav-item__meta">
                      {new Date(item.date_suivi).toLocaleString('fr-FR')} ·{' '}
                      <span className="stars" aria-label={`${item.satisfaction_etoiles} sur 5`}>
                        {etoiles(item.satisfaction_etoiles)}
                      </span>
                    </span>
                  </button>
                );
              })}
              <TablePagination {...pagination} onPageChange={pagination.setPage} libelle="dossiers" />
            </>
          )}
        </section>

        <section className="card" style={{ padding: 18 }} aria-label="Instruction du dossier">
          {!selected ? (
            <p className="sub">Sélectionnez un dossier pour l&apos;instruire.</p>
          ) : (
            <div className="sav-detail" key={selected.id}>
              <div className="sav-detail__head">
                <h2>Instruction du dossier SAV</h2>
                <Badge tone={estIncident ? 'red' : 'blue'}>
                  {estIncident ? 'Incident signalé' : "Suivi d'utilisation"}
                </Badge>
              </div>

              <div className="kv-grid">
                <div className="kv">
                  <span>Produit</span>
                  <strong className="mono">{selected.produit?.numero_serie ?? selected.produit_id}</strong>
                </div>
                <div className="kv">
                  <span>Modèle</span>
                  <strong>{selected.produit?.modele ?? '—'}</strong>
                </div>
                <div className="kv">
                  <span>Statut actuel</span>
                  <div><Badge tone="grey">{selected.produit?.statut_stock ?? '—'}</Badge></div>
                </div>
                <div className="kv">
                  <span>{selected.type_beneficiaire === 'ACHETEUR' ? 'Acheteur (vente revendeur)' : 'Ménage bénéficiaire'}</span>
                  <strong>{libelleBeneficiaire(selected)}</strong>
                </div>
                <div className="kv">
                  <span>Sensibilisation réalisée</span>
                  <strong>{selected.sensibilisation_realisee ? 'Oui' : 'Non'}</strong>
                </div>
                <div className="kv">
                  <span>Satisfaction</span>
                  <div>
                    <span className="stars">{etoiles(selected.satisfaction_etoiles)}</span>{' '}
                    {selected.satisfaction_etoiles}/5
                  </div>
                </div>
                <div className="kv kv--wide">
                  <span>Constat</span>
                  <strong>
                    {libelleConstat(estIncident ? selected.detail_incident : selected.detail_utilisation)}
                  </strong>
                </div>
                <div className="kv kv--wide">
                  <span>Position GPS</span>
                  <div>
                    {selected.latitude.toFixed(6)}, {selected.longitude.toFixed(6)}
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${selected.latitude}&mlon=${selected.longitude}#map=16/${selected.latitude}/${selected.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MapPin size={14} aria-hidden="true" /> Voir la carte
                    </a>
                  </div>
                </div>
              </div>

              <div>
                <h2 style={{ marginBottom: 8 }}>État de la garantie (1 mois)</h2>
                {selected.garantie ? (
                  <div className="sav-guarantee">
                    <span>
                      Du {new Date(selected.garantie.date_activation).toLocaleDateString('fr-FR')} au{' '}
                      {new Date(selected.garantie.date_expiration).toLocaleDateString('fr-FR')}
                    </span>
                    {selected.garantie.statut === 'desactivee' ? (
                      <Badge tone="amber">
                        Désactivée — produit {selected.garantie.motif_desactivation === 'rebut' ? 'rebuté' : 'retourné'}
                      </Badge>
                    ) : (
                      <Badge tone={selected.garantie.statut === 'actif' ? 'green' : 'red'}>
                        {selected.garantie.statut === 'actif'
                          ? `Active (${selected.garantie.pourcentage_restant.toFixed(0)}%)`
                          : 'Expirée (0%)'}
                      </Badge>
                    )}
                  </div>
                ) : (
                  <div className="sav-guarantee sav-guarantee--none">
                    <ShieldAlert size={15} aria-hidden="true" />
                    Aucune garantie enregistrée pour ce produit.
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </WorkspaceLayout>
  );
}
