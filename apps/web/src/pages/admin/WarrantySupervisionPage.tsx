import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import Badge from '../../components/ui/Badge';
import PageHeader from '../../components/ui/PageHeader';
import {
  warrantyService,
  type GarantieItem,
  type StatutGarantie,
} from '../../services/warranty.service';

function calculerEtatTempsReel(g: GarantieItem, nowMs: number) {
  const debut = new Date(g.date_activation).getTime();
  const fin = new Date(g.date_expiration).getTime();
  const duree = fin - debut;
  const restantMs = fin - nowMs;

  if (!Number.isFinite(duree) || duree <= 0 || restantMs <= 0) {
    return {
      pourcentage: 0,
      statut: 'expiree' as StatutGarantie,
      joursRestants: 0,
      alerte: 'rouge' as const,
      alerteTexte: 'Expirée',
    };
  }

  const pct = Math.min(100, Math.max(0, Math.round((restantMs / duree) * 10000) / 100));
  const joursRestants = Math.ceil(restantMs / 86_400_000);
  const alerte =
    joursRestants <= 2
      ? ('rouge' as const)
      : joursRestants <= 7
        ? ('jaune' as const)
        : ('vert' as const);

  return {
    pourcentage: pct,
    statut: 'active' as StatutGarantie,
    joursRestants,
    alerte,
    alerteTexte: joursRestants <= 7 ? `J-${joursRestants}` : `${joursRestants} j restants`,
  };
}

function formatBeneficiaire(g: GarantieItem): string {
  if (g.beneficiaire) {
    return (
      g.beneficiaire.nom_chef_menage ||
      g.beneficiaire.anarana_sy_fanampiny_loham_pianakaviana ||
      g.beneficiaire.nom ||
      g.beneficiaire.telephone ||
      g.beneficiaire.id
    );
  }
  if (g.utilisateur) {
    const full = [g.utilisateur.firstName, g.utilisateur.lastName]
      .filter(Boolean)
      .join(' ')
      .trim();
    return full || g.utilisateur.username || g.utilisateur.id;
  }
  return '—';
}

export default function WarrantySupervisionPage() {
  const [garanties, setGaranties] = useState<GarantieItem[]>([]);
  const [statutFiltre, setStatutFiltre] = useState<'' | StatutGarantie>('');
  const [rechercheSerie, setRechercheSerie] = useState('');
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const charger = useCallback(async () => {
    setLoading(true);
    setErreur(null);
    try {
      const data = await warrantyService.listerGaranties();
      setGaranties(data);
    } catch (err: unknown) {
      setErreur(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les garanties.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const garantiesFiltrees = useMemo(() => {
    const q = rechercheSerie.trim().toLowerCase();
    return garanties
      .map((g) => ({ item: g, etat: calculerEtatTempsReel(g, nowMs) }))
      .filter(({ item, etat }) => {
        if (statutFiltre && etat.statut !== statutFiltre) return false;
        if (q) {
          const serie = (item.produit?.numero_serie ?? '').toLowerCase();
          if (!serie.includes(q)) return false;
        }
        return true;
      });
  }, [garanties, statutFiltre, rechercheSerie, nowMs]);

  return (
    <WorkspaceLayout tag="· PHAOS TRACE — Garantie">
      <PageHeader
        title="Supervision des garanties (1 mois)"
        subtitle="Suivi en mode liste des équipements sous garantie active ou expirée"
      />

      <div
        className="card"
        style={{
          padding: 16,
          marginBottom: 16,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <select
            value={statutFiltre}
            onChange={(e) => setStatutFiltre(e.target.value as '' | StatutGarantie)}
            style={{
              padding: '8px 12px',
              borderRadius: 7,
              border: '1px solid var(--line)',
              background: 'var(--card-bg)',
              color: 'var(--ink)',
            }}
          >
            <option value="">Tous les statuts</option>
            <option value="active">Sous-garantie (active)</option>
            <option value="expiree">Expirée</option>
          </select>

          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--muted)',
              }}
            />
            <input
              value={rechercheSerie}
              onChange={(e) => setRechercheSerie(e.target.value)}
              placeholder="Rechercher par numéro de série…"
              style={{
                padding: '8px 12px 8px 30px',
                borderRadius: 7,
                border: '1px solid var(--line)',
                background: 'var(--card-bg)',
                color: 'var(--ink)',
                minWidth: 240,
              }}
            />
          </div>
        </div>

        <button
          type="button"
          className="btn"
          onClick={() => void charger()}
          disabled={loading}
        >
          <RefreshCw size={14} /> Actualiser
        </button>
      </div>

      {erreur && (
        <div
          style={{
            padding: 12,
            borderRadius: 8,
            background: 'rgba(239,68,68,0.1)',
            border: '1px solid rgba(239,68,68,0.35)',
            color: 'var(--danger-text)',
            marginBottom: 16,
          }}
        >
          {erreur}
        </div>
      )}

      <div className="card" style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Numéro de série</th>
              <th>Modèle</th>
              <th>Ménage / Bénéficiaire</th>
              <th>Date de remise</th>
              <th>Jauge du % restant</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 24 }}>
                  Chargement…
                </td>
              </tr>
            ) : garantiesFiltrees.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 24 }}>
                  Aucune garantie enregistrée pour ces critères.
                </td>
              </tr>
            ) : (
              garantiesFiltrees.map(({ item, etat }) => {
                const barColor =
                  etat.alerte === 'rouge'
                    ? '#dc2626'
                    : etat.alerte === 'jaune'
                      ? '#d97706'
                      : '#16a34a';

                return (
                  <tr key={item.id}>
                    <td className="mono strong-cell">
                      {item.produit?.numero_serie ?? item.produit_id}
                    </td>
                    <td>{item.produit?.modele ?? '—'}</td>
                    <td>{formatBeneficiaire(item)}</td>
                    <td>
                      {new Date(item.date_activation).toLocaleDateString('fr-FR')}
                    </td>
                    <td style={{ minWidth: 200 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div
                          style={{
                            flex: 1,
                            height: 8,
                            borderRadius: 999,
                            background: 'var(--soft, #e2e8f0)',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${etat.pourcentage}%`,
                              height: '100%',
                              backgroundColor: barColor,
                              transition: 'width 0.3s ease',
                            }}
                          />
                        </div>
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: barColor,
                            minWidth: 96,
                          }}
                        >
                          {etat.pourcentage.toFixed(0)}% ({etat.alerteTexte})
                        </span>
                      </div>
                    </td>
                    <td>
                      {etat.statut === 'active' ? (
                        <Badge tone="green">Sous-garantie</Badge>
                      ) : (
                        <Badge tone="red">Expirée</Badge>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </WorkspaceLayout>
  );
}
