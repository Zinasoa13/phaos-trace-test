import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { anomaliesApi, type AnomalieItem } from '../../services/anomalies.api';
import { usePagination } from '../../hooks/usePagination';
import TablePagination from '../ui/TablePagination';

const PRIORITE: Record<string, number> = {
  CRITIQUE: 3,
  ELEVEE: 2,
  MOYENNE: 1,
};

const TYPE_LABEL: Record<string, string> = {
  DOUBLON_QR: 'Doublon QR code',
  LOT_INSUFFISANT: 'Lot insuffisant',
  STOCK_NEGATIF: 'Stock négatif',
  MANQUE_PREUVE_FACTURE: 'Manque de preuves — Facture de paiement',
  DONNEES_MENAGE_MANQUANTES: 'Ménage — données manquantes',
  TELEPHONE_MENAGE_INVALIDE: 'Ménage — téléphone invalide',
  DONNEES_CLIENT_MANQUANTES: 'Client ministère — données manquantes',
  TELEPHONE_CLIENT_INVALIDE: 'Client ministère — contact invalide',
  DONNEES_PRODUIT_MANQUANTES: 'Produit importé — données manquantes',
};

/**
 * Anomalies de données importées : corrigées depuis le tableau des ménages
 * ou celui des clients ministère (page Import / Export).
 */
function lienCorrection(anomalie: AnomalieItem): string | null {
  if (anomalie.mouvement_type === 'LOT_PRODUIT') {
    // Corrigé dans la relecture de l'import (lignes du brouillon).
    const lotImport = anomalie.metadata?.lot_import_id;
    return typeof lotImport === 'string' ? `/admin/imports/${lotImport}/review` : '/admin/produits';
  }
  if (anomalie.mouvement_type === 'CLIENT') {
    const nom = anomalie.metadata?.client_nom;
    return `/admin/imports?mode=clients${typeof nom === 'string' ? `&q=${encodeURIComponent(nom)}` : ''}`;
  }
  if (anomalie.mouvement_type !== 'MENAGE') return null;
  const reference = anomalie.metadata?.menage_numero_serie ?? anomalie.metadata?.menage_nom;
  return typeof reference === 'string'
    ? `/admin/menages?q=${encodeURIComponent(reference)}`
    : '/admin/menages';
}

function badgeStyle(anomalie: AnomalieItem): CSSProperties {
  const couleurs: Record<string, { background: string; color: string }> = {
    rouge: { background: 'var(--chip-red-bg)', color: 'var(--chip-red-text)' },
    orange: { background: 'var(--chip-orange-bg)', color: 'var(--chip-orange-text)' },
    jaune: { background: 'var(--chip-amber-bg)', color: 'var(--chip-amber-text)' },
  };
  return {
    display: 'inline-block',
    padding: '4px 8px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 700,
    ...(couleurs[anomalie.couleur] ?? couleurs.orange),
  };
}

function contexte(anomalie: AnomalieItem): string {
  const metadata = anomalie.metadata ?? {};
  if (anomalie.type_anomalie === 'MANQUE_PREUVE_FACTURE') {
    const mouvement = metadata.mouvement === 'DISTRIBUTION_SUBVENTIONNEE'
      ? 'Distribution subventionnée'
      : 'Vente';
    const document = typeof metadata.document_manquant === 'string'
      ? metadata.document_manquant
      : 'Facture de paiement';
    return `${mouvement} · ${document}`;
  }
  if (anomalie.type_anomalie === 'STOCK_NEGATIF') {
    const solde = metadata.solde_calcule;
    const entrepot = metadata.entrepot_id;
    return [
      typeof entrepot === 'string' ? `Entrepôt ${entrepot}` : null,
      typeof solde === 'number' ? `Solde calculé : ${solde}` : null,
    ].filter(Boolean).join(' · ') || anomalie.description;
  }
  if (anomalie.type_anomalie === 'DONNEES_MENAGE_MANQUANTES' && Array.isArray(metadata.champs_manquants)) {
    return `Ménage ${String(metadata.menage_numero_serie ?? '')} · ${String(metadata.menage_nom ?? '')} · Manquant : ${metadata.champs_manquants.join(', ')}`;
  }
  if (anomalie.type_anomalie === 'TELEPHONE_MENAGE_INVALIDE') {
    return `Ménage ${String(metadata.menage_numero_serie ?? '')} · ${String(metadata.menage_nom ?? '')} · Téléphone saisi : ${String(metadata.telephone_saisi ?? '')}`;
  }
  if (anomalie.type_anomalie === 'DONNEES_PRODUIT_MANQUANTES' && Array.isArray(metadata.champs_manquants)) {
    return `${String(metadata.produit_designation ?? metadata.modele ?? '')} · Manquant : ${metadata.champs_manquants.join(', ')}`;
  }
  if (anomalie.type_anomalie === 'DONNEES_CLIENT_MANQUANTES' && Array.isArray(metadata.champs_manquants)) {
    return `Client ${String(metadata.client_nom ?? '')} · Manquant : ${metadata.champs_manquants.join(', ')}`;
  }
  if (anomalie.type_anomalie === 'TELEPHONE_CLIENT_INVALIDE') {
    return `Client ${String(metadata.client_nom ?? '')} · Contact saisi : ${String(metadata.telephone_saisi ?? '')}`;
  }
  if (anomalie.numero_serie) return `Série ${anomalie.numero_serie}`;
  return anomalie.description;
}

export default function AnomaliesTable() {
  const [anomalies, setAnomalies] = useState<AnomalieItem[]>([]);
  const [chargement, setChargement] = useState(true);
  const [traitementId, setTraitementId] = useState<string | null>(null);
  const [erreur, setErreur] = useState('');
  const pagination = usePagination(anomalies);

  const charger = useCallback(async () => {
    setChargement(true);
    try {
      const liste = await anomaliesApi.listerActives();
      liste.sort(
        (a, b) =>
          (PRIORITE[b.niveau_gravite] ?? 0) - (PRIORITE[a.niveau_gravite] ?? 0) ||
          new Date(b.date_detection).getTime() - new Date(a.date_detection).getTime(),
      );
      setAnomalies(liste);
      setErreur('');
    } catch (error) {
      setErreur(error instanceof Error ? error.message : 'Impossible de charger les anomalies.');
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  const traiter = async (anomalie: AnomalieItem) => {
    setTraitementId(anomalie.id);
    setAnomalies((courantes) => courantes.filter((item) => item.id !== anomalie.id));
    setErreur('');
    try {
      await anomaliesApi.traiter(anomalie.id);
    } catch (error) {
      setAnomalies((courantes) => [anomalie, ...courantes].sort(
        (a, b) =>
          (PRIORITE[b.niveau_gravite] ?? 0) - (PRIORITE[a.niveau_gravite] ?? 0) ||
          new Date(b.date_detection).getTime() - new Date(a.date_detection).getTime(),
      ));
      setErreur(error instanceof Error ? error.message : 'Impossible de traiter cette anomalie.');
    } finally {
      setTraitementId(null);
    }
  };

  return (
    <section className="card" style={{ marginTop: 16, overflowX: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12 }}>
        <div>
          <h2 style={{ margin: 0 }}>Anomalies actives</h2>
          <p className="sub" style={{ margin: '4px 0 0' }}>{anomalies.length} anomalie(s) à traiter</p>
        </div>
        <button type="button" className="btn" onClick={() => void charger()} disabled={chargement}>
          Actualiser
        </button>
      </div>
      {erreur && <p role="alert" style={{ color: 'var(--danger-text)' }}>{erreur}</p>}
      {chargement && anomalies.length === 0 ? (
        <p role="status">Chargement des anomalies…</p>
      ) : anomalies.length === 0 ? (
        <p>Aucune anomalie active.</p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
          <thead>
            <tr>
              {['Type d’anomalie', 'Mouvement / Contexte', 'Gravité & couleur', 'Date', 'Action'].map((titre) => (
                <th key={titre} scope="col" style={{ textAlign: 'left', padding: 10, borderBottom: '1px solid var(--line)' }}>
                  {titre}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pagination.pageItems.map((anomalie) => {
              const score = anomalie.metadata?.score_risque;
              return (
                <tr key={anomalie.id}>
                  <td style={{ padding: 10, borderBottom: '1px solid var(--line)', fontWeight: 600 }}>
                    {TYPE_LABEL[anomalie.type_anomalie] ?? anomalie.type_anomalie}
                    <div className="sub">{anomalie.description}</div>
                  </td>
                  <td style={{ padding: 10, borderBottom: '1px solid var(--line)' }}>
                    {contexte(anomalie)}
                  </td>
                  <td style={{ padding: 10, borderBottom: '1px solid var(--line)', whiteSpace: 'nowrap' }}>
                    <span style={badgeStyle(anomalie)}>
                      {anomalie.niveau_gravite} · {anomalie.couleur.toUpperCase()}
                    </span>
                    {typeof score === 'number' && (
                      <div className="sub">Score risque : {(score * 100).toFixed(0)}%</div>
                    )}
                  </td>
                  <td style={{ padding: 10, borderBottom: '1px solid var(--line)', whiteSpace: 'nowrap' }}>
                    {new Date(anomalie.date_detection).toLocaleString('fr-FR')}
                  </td>
                  <td style={{ padding: 10, borderBottom: '1px solid var(--line)', whiteSpace: 'nowrap' }}>
                    {lienCorrection(anomalie) && (
                      <Link
                        to={lienCorrection(anomalie) ?? '/admin/menages'}
                        className="btn"
                        style={{ marginRight: 6 }}
                        title="Ouvrir le ménage dans le tableau des ménages pour compléter ses données"
                      >
                        CORRIGER
                      </Link>
                    )}
                    <button
                      type="button"
                      className="btn"
                      onClick={() => void traiter(anomalie)}
                      disabled={traitementId !== null}
                      aria-label={`Traiter ${TYPE_LABEL[anomalie.type_anomalie] ?? anomalie.type_anomalie}`}
                    >
                      TRAITER
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <TablePagination {...pagination} onPageChange={pagination.setPage} libelle="anomalies" />
    </section>
  );
}
