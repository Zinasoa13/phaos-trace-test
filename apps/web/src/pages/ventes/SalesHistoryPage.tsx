import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Eye, MapPin, RefreshCw, Search } from 'lucide-react';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import PageHeader from '../../components/ui/PageHeader';
import {
  ventesApi,
  type TypeVente,
  type VenteItem,
} from '../../services/ventes.api';

const TYPE_VENTE_LABELS: Record<
  TypeVente,
  { label: string; tone: 'blue' | 'green' | 'amber' }
> = {
  VENTE_REVENDEUR: { label: 'Vente à revendeur', tone: 'amber' },
  VENTE_MENAGE_AGENT: { label: 'Vente ménage (Agent)', tone: 'green' },
  VENTE_MENAGE_REVENDEUR: { label: 'Vente ménage (Revendeur)', tone: 'blue' },
};

function formatAuteur(v: VenteItem): string {
  if (!v.vendeurAgent) return v.vendeur_agent_id;
  const full = [v.vendeurAgent.firstName, v.vendeurAgent.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();
  return full || v.vendeurAgent.username || v.vendeur_agent_id;
}

function formatProduits(v: VenteItem): string {
  const items = (v.produits ?? [])
    .map((p) => p.numero_serie || p.produit?.numero_serie || p.produit_id)
    .filter(Boolean);
  return items.length > 0 ? items.join(', ') : '—';
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function SalesHistoryPage() {
  const [ventes, setVentes] = useState<VenteItem[]>([]);
  const [typeFiltre, setTypeFiltre] = useState<TypeVente | ''>('');
  const [recherche, setRecherche] = useState('');
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [selected, setSelected] = useState<VenteItem | null>(null);

  const chargerVentes = useCallback(async () => {
    setLoading(true);
    setErreur(null);
    try {
      const data = await ventesApi.listerVentes(typeFiltre);
      setVentes(data);
    } catch (err: unknown) {
      setErreur(
        err instanceof Error
          ? err.message
          : "Impossible de charger l'historique des ventes.",
      );
    } finally {
      setLoading(false);
    }
  }, [typeFiltre]);

  useEffect(() => {
    void chargerVentes();
  }, [chargerVentes]);

  const ventesFiltrees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return ventes;
    return ventes.filter((v) => {
      const hay = [
        v.nom_acheteur,
        v.telephone_acheteur,
        v.adresse_village_fokontany,
        v.qr_code_foyer ?? '',
        formatAuteur(v),
        formatProduits(v),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [ventes, recherche]);

  const handleExportCsv = () => {
    const headers = [
      'ID Vente',
      'Date',
      'Type de vente',
      'Auteur',
      'Acheteur',
      'Téléphone',
      'Adresse / Fokontany',
      'QR Foyer',
      'Produits / Séries',
      'Montant (Ar)',
      'Statut paiement',
      'Facture Dolibarr',
      'Latitude',
      'Longitude',
      'Compte Revendeur',
    ];

    const rows = ventesFiltrees.map((v) => [
      v.id,
      new Date(v.date_vente).toISOString(),
      TYPE_VENTE_LABELS[v.type_vente]?.label ?? v.type_vente,
      formatAuteur(v),
      v.nom_acheteur,
      v.telephone_acheteur,
      v.adresse_village_fokontany,
      v.qr_code_foyer ?? '',
      formatProduits(v),
      v.montant_total,
      v.statut_paiement,
      `PHAOS-VENTE-${v.id}`,
      v.latitude,
      v.longitude,
      v.revendeurCree ? (v.revendeurCree.isActive ? 'Actif' : 'Inactif') : '—',
    ]);

    const csvContent = [
      headers.map(escapeCsvCell).join(';'),
      ...rows.map((r) => r.map(escapeCsvCell).join(';')),
    ].join('\n');

    const blob = new Blob([`\uFEFF${csvContent}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `historique-ventes-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <WorkspaceLayout tag="· PHAOS TRACE — Ventes & Audit">
      <PageHeader
        title="Historique unifié des ventes"
        subtitle="Audit des 3 canaux : Vente à revendeur, Vente ménage (Agent) et Vente ménage (Revendeur)"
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
            value={typeFiltre}
            onChange={(e) => setTypeFiltre(e.target.value as TypeVente | '')}
            style={{
              padding: '8px 12px',
              borderRadius: 7,
              border: '1px solid var(--line)',
              background: 'var(--card-bg)',
              color: 'var(--ink)',
            }}
          >
            <option value="">Tous les types de vente</option>
            <option value="VENTE_REVENDEUR">Vente à revendeur</option>
            <option value="VENTE_MENAGE_AGENT">Vente ménage (Agent)</option>
            <option value="VENTE_MENAGE_REVENDEUR">Vente ménage (Revendeur)</option>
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
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher acheteur, QR, série…"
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

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn"
            onClick={() => void chargerVentes()}
            disabled={loading}
          >
            <RefreshCw size={14} /> Actualiser
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={handleExportCsv}
            disabled={ventesFiltrees.length === 0}
          >
            <Download size={14} /> Export CSV / Excel
          </button>
        </div>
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
              <th>Date</th>
              <th>Type de vente</th>
              <th>Auteur</th>
              <th>Acheteur / QR</th>
              <th>Produits / Séries</th>
              <th>Montant (Payé)</th>
              <th>Facture Dolibarr</th>
              <th>Revendeur</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: 24 }}>
                  Chargement…
                </td>
              </tr>
            ) : ventesFiltrees.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: 24 }}>
                  Aucune vente enregistrée pour ces critères.
                </td>
              </tr>
            ) : (
              ventesFiltrees.map((v) => {
                const badge = TYPE_VENTE_LABELS[v.type_vente] ?? {
                  label: v.type_vente,
                  tone: 'grey' as const,
                };
                return (
                  <tr key={v.id}>
                    <td>{new Date(v.date_vente).toLocaleString('fr-FR')}</td>
                    <td>
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                    </td>
                    <td>{formatAuteur(v)}</td>
                    <td>
                      <div>
                        <strong>{v.nom_acheteur}</strong>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        {v.telephone_acheteur}
                        {v.qr_code_foyer ? ` · QR: ${v.qr_code_foyer}` : ''}
                      </div>
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {formatProduits(v)}
                    </td>
                    <td>
                      <strong>{v.montant_total} Ar</strong>{' '}
                      <Badge tone="green">{v.statut_paiement}</Badge>
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      PHAOS-VENTE-{v.id.slice(0, 8)}
                    </td>
                    <td>
                      {v.revendeurCree ? (
                        <Badge tone={v.revendeurCree.isActive ? 'green' : 'grey'}>
                          {v.revendeurCree.isActive ? 'Compte actif' : 'Inactif'}
                        </Badge>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setSelected(v)}
                      >
                        <Eye size={14} /> Détails
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <Modal
          title={`Détails de la vente — ${TYPE_VENTE_LABELS[selected.type_vente]?.label ?? selected.type_vente}`}
          onClose={() => setSelected(null)}
        >
          <div style={{ display: 'grid', gap: 10, fontSize: 14 }}>
            <div>
              <strong>Auteur :</strong> {formatAuteur(selected)}
            </div>
            <div>
              <strong>Acheteur :</strong> {selected.nom_acheteur} (
              {selected.telephone_acheteur})
            </div>
            <div>
              <strong>Adresse / Fokontany :</strong>{' '}
              {selected.adresse_village_fokontany}
            </div>
            {selected.qr_code_foyer && (
              <div>
                <strong>QR Code Foyer :</strong>{' '}
                <span className="mono">{selected.qr_code_foyer}</span>
              </div>
            )}
            {selected.taille_menage != null && (
              <div>
                <strong>Taille du ménage :</strong> {selected.taille_menage}
              </div>
            )}
            <div>
              <strong>Produits :</strong> {formatProduits(selected)}
            </div>
            <div>
              <strong>Montant :</strong> {selected.montant_total} Ar (
              {selected.moyen_paiement} • {selected.statut_paiement})
            </div>
            <div>
              <strong>Référence Facture Dolibarr :</strong>{' '}
              <span className="mono">PHAOS-VENTE-{selected.id}</span>
            </div>
            <div>
              <strong>GPS :</strong> {selected.latitude.toFixed(6)},{' '}
              {selected.longitude.toFixed(6)}{' '}
              <a
                href={`https://www.openstreetmap.org/?mlat=${selected.latitude}&mlon=${selected.longitude}#map=16/${selected.latitude}/${selected.longitude}`}
                target="_blank"
                rel="noreferrer"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 8 }}
              >
                <MapPin size={14} /> Voir sur la carte
              </a>
            </div>
            <div>
              <strong>Preuves photographiques :</strong>{' '}
              {(selected.piecesPreuve ?? []).length === 0 ? (
                <span>Aucune photo jointe</span>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                  {(selected.piecesPreuve ?? []).map((p) => (
                    <a
                      key={p.id}
                      href={p.url_fichier}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <img
                        src={p.url_fichier}
                        alt="Preuve vente"
                        style={{
                          width: 96,
                          height: 96,
                          objectFit: 'cover',
                          borderRadius: 8,
                          border: '1px solid var(--line)',
                        }}
                      />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
    </WorkspaceLayout>
  );
}
