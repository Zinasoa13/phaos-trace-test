import { useCallback, useEffect, useMemo, useState } from 'react';
import PageHeader from '../../components/ui/PageHeader';
import Badge, { type Tone } from '../../components/ui/Badge';
import KpiCard from '../../components/ui/KpiCard';
import Modal from '../../components/ui/Modal';
import {
  verificationService,
  type CompteursMouvements,
  type MouvementVerification,
  type StatutVerification,
  type TypeMouvementVerification,
} from '../../services/verification.service';

const COMPTEURS_INITIAUX: CompteursMouvements = {
  total: 0,
  ventes: 0,
  distributions: 0,
  retours: 0,
  rebuts: 0,
  anomalies: 0,
  bloques: 0,
};

const TYPES_MOUVEMENT: Array<{
  valeur: TypeMouvementVerification | '';
  libelle: string;
}> = [
  { valeur: '', libelle: 'Tous les mouvements' },
  { valeur: 'VENTE', libelle: 'Ventes' },
  { valeur: 'DISTRIBUTION', libelle: 'Distributions' },
  { valeur: 'RETOUR', libelle: 'Retours' },
  { valeur: 'REBUT', libelle: 'Rebut' },
];

const STATUTS: Array<{ valeur: StatutVerification | ''; libelle: string }> = [
  { valeur: '', libelle: 'Tous les statuts' },
  { valeur: 'anomalie', libelle: 'Anomalie' },
  { valeur: 'vendu', libelle: 'Vendu' },
  { valeur: 'distribue', libelle: 'Distribué' },
  { valeur: 'retourne', libelle: 'Retourné' },
  { valeur: 'rebut', libelle: 'Rebuté' },
];

function formaterDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function tonStatut(mouvement: MouvementVerification): Tone {
  if (mouvement.statut === 'anomalie') {
    return mouvement.bloque ? 'red' : 'amber';
  }
  if (mouvement.statut === 'vendu' || mouvement.statut === 'distribue') {
    return 'green';
  }
  if (mouvement.statut === 'rebut') return 'red';
  return 'grey';
}

function tonGravite(niveau: string): Tone {
  if (niveau === 'CRITIQUE') return 'red';
  if (niveau === 'ELEVEE') return 'amber';
  return 'grey';
}

function acteurPrincipal(mouvement: MouvementVerification): string {
  const acteur = mouvement.agent ?? mouvement.revendeur ?? mouvement.menage;
  return acteur?.nom ?? '—';
}

function factureMouvement(mouvement: MouvementVerification): {
  libelle: string;
  tone: Tone;
} {
  if (mouvement.type === 'RETOUR' || mouvement.type === 'REBUT') {
    return { libelle: 'Non applicable', tone: 'grey' };
  }
  if (mouvement.facture_manquante) {
    return { libelle: 'Manquante', tone: 'red' };
  }
  return mouvement.facture_paiement_url
    ? { libelle: 'Fournie', tone: 'green' }
    : { libelle: 'Non requise', tone: 'grey' };
}

function controleQr(mouvement: MouvementVerification): {
  libelle: string;
  tone: Tone;
  detail: string;
} {
  const types = mouvement.anomalies
    .filter((anomalie) => anomalie.active)
    .map((anomalie) => anomalie.type_anomalie);

  if (mouvement.qr_inconnu || types.includes('QR_CODE_INCONNU')) {
    return {
      libelle: 'QR inconnu',
      tone: 'red',
      detail:
        'Le QR code est absent de la base PHAOS. La validation du mouvement est bloquée.',
    };
  }
  if (
    mouvement.qr_doublon ||
    types.includes('DOUBLON_QR_CODE') ||
    types.includes('DOUBLON_QR')
  ) {
    return {
      libelle: 'Doublon QR',
      tone: 'red',
      detail:
        'Le QR code est déjà utilisé sur un autre mouvement actif. La validation du mouvement est bloquée.',
    };
  }
  if (!mouvement.produit.code_qr) {
    return {
      libelle: 'Non renseigné',
      tone: 'amber',
      detail: 'Aucun QR code n’est rattaché à ce produit.',
    };
  }
  return {
    libelle: 'QR connu',
    tone: 'green',
    detail: 'Le QR code est présent en base PHAOS.',
  };
}

function qrBloquant(mouvement: MouvementVerification): boolean {
  return (
    Boolean(mouvement.qr_inconnu) ||
    Boolean(mouvement.qr_doublon) ||
    mouvement.anomalies.some(
      (anomalie) =>
        anomalie.active &&
        (anomalie.type_anomalie === 'QR_CODE_INCONNU' ||
          anomalie.type_anomalie === 'DOUBLON_QR_CODE' ||
          anomalie.type_anomalie === 'DOUBLON_QR'),
    )
  );
}

export default function VerificationPage() {
  const [mouvements, setMouvements] = useState<MouvementVerification[]>([]);
  const [compteurs, setCompteurs] =
    useState<CompteursMouvements>(COMPTEURS_INITIAUX);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(50);
  const [type, setType] = useState<TypeMouvementVerification | ''>('');
  const [statut, setStatut] = useState<StatutVerification | ''>('');
  const [recherche, setRecherche] = useState('');
  const [anomaliesSeulement, setAnomaliesSeulement] = useState(false);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');

  const [selection, setSelection] = useState<MouvementVerification | null>(
    null,
  );
  const [detailChargement, setDetailChargement] = useState(false);
  const [detailErreur, setDetailErreur] = useState('');

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur('');
    try {
      const reponse = await verificationService.listerMouvements({
        type,
        statut,
        search: recherche,
        anomalies: anomaliesSeulement,
        page,
        limit,
      });
      setMouvements(reponse.items);
      setCompteurs(reponse.compteurs);
      setTotal(reponse.total);
    } catch (cause: unknown) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'Impossible de charger les mouvements vérifiés.',
      );
    } finally {
      setChargement(false);
    }
  }, [type, statut, recherche, anomaliesSeulement, page, limit]);

  useEffect(() => {
    void charger();
  }, [charger]);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(total / limit)),
    [total, limit],
  );

  const qrBloques = useMemo(
    () => mouvements.filter(qrBloquant).length,
    [mouvements],
  );

  const ouvrirFiche = useCallback(async (mouvement: MouvementVerification) => {
    setSelection(mouvement);
    setDetailErreur('');
    setDetailChargement(true);
    try {
      const detail = await verificationService.obtenirMouvement(mouvement.id);
      setSelection(detail);
    } catch (cause: unknown) {
      setDetailErreur(
        cause instanceof Error
          ? cause.message
          : 'La fiche détaillée n’a pas pu être chargée.',
      );
    } finally {
      setDetailChargement(false);
    }
  }, []);

  const fermerFiche = useCallback(() => {
    setSelection(null);
    setDetailErreur('');
    setDetailChargement(false);
  }, []);

  const qrSelection = selection ? controleQr(selection) : null;

  return (
    <>
      <PageHeader
        title="Contrôle, vérification et validation"
        subtitle="Mouvements produits, anomalies actives et blocages QR code."
        action={
          <button type="button" className="btn" onClick={() => void charger()}>
            Actualiser
          </button>
        }
      />

      {qrBloques > 0 && (
        <div
          role="alert"
          style={{
            border: '1px solid var(--danger-border)',
            background: 'var(--danger-bg)',
            color: 'var(--danger-text)',
            padding: '10px 14px',
            borderRadius: 8,
            margin: '14px 0',
            fontSize: 13,
          }}
        >
          <strong>
            {qrBloques} mouvement(s) bloqué(s) par un QR code inconnu ou un
            doublon QR code.
          </strong>{' '}
          La validation est suspendue pour ces mouvements.
        </div>
      )}

      <div className="grid g4" style={{ margin: '14px 0', alignItems: 'end' }}>
        <label className="field">
          Type de mouvement
          <select
            value={type}
            onChange={(event) => {
              setType(event.target.value as TypeMouvementVerification | '');
              setPage(1);
            }}
          >
            {TYPES_MOUVEMENT.map((option) => (
              <option key={option.valeur || 'tous'} value={option.valeur}>
                {option.libelle}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Statut
          <select
            value={statut}
            onChange={(event) => {
              setStatut(event.target.value as StatutVerification | '');
              setPage(1);
            }}
          >
            {STATUTS.map((option) => (
              <option key={option.valeur || 'tous'} value={option.valeur}>
                {option.libelle}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Recherche
          <input
            placeholder="Numéro de série, QR code, acteur, région…"
            value={recherche}
            onChange={(event) => {
              setRecherche(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <label
          className="field"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
        >
          <input
            type="checkbox"
            checked={anomaliesSeulement}
            onChange={(event) => {
              setAnomaliesSeulement(event.target.checked);
              setPage(1);
            }}
          />
          Anomalies uniquement
        </label>
      </div>

      <div className="grid g4" style={{ marginBottom: 14 }}>
        <KpiCard label="Mouvements" value={compteurs.total} />
        <KpiCard tone="green" label="Ventes" value={compteurs.ventes} />
        <KpiCard tone="blue" label="Distributions" value={compteurs.distributions} />
        <KpiCard
          tone="orange"
          label="Retours / Rebuts"
          value={compteurs.retours + compteurs.rebuts}
        />
        <KpiCard tone="orange" label="Anomalies" value={compteurs.anomalies} />
        <KpiCard tone="red" label="Bloqués" value={compteurs.bloques} />
      </div>

      {erreur && (
        <p role="alert" style={{ color: 'var(--danger-text)', marginBottom: 12 }}>
          {erreur}
        </p>
      )}

      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table>
          <thead style={{ background: 'var(--soft)' }}>
            <tr>
              <th>Produit</th>
              <th>Code QR</th>
              <th>Contrôle QR</th>
              <th>Type</th>
              <th>Date</th>
              <th>Région</th>
              <th>Agent / Acteur</th>
              <th>Facture</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {chargement && (
              <tr>
                <td colSpan={9} className="empty-cell">
                  Chargement des mouvements vérifiés…
                </td>
              </tr>
            )}

            {!chargement && !mouvements.length && (
              <tr>
                <td colSpan={9} className="empty-cell">
                  Aucun mouvement ne correspond aux filtres sélectionnés.
                </td>
              </tr>
            )}

            {!chargement &&
              mouvements.map((mouvement) => {
                const qr = controleQr(mouvement);
                const facture = factureMouvement(mouvement);
                const bloque = qrBloquant(mouvement);
                return (
                  <tr
                    key={`${mouvement.type}-${mouvement.id}`}
                    onClick={() => void ouvrirFiche(mouvement)}
                    style={{
                      cursor: 'pointer',
                      background: bloque ? 'var(--danger-bg)' : undefined,
                      borderLeft: bloque
                        ? '3px solid #dc2626'
                        : '3px solid transparent',
                    }}
                  >
                    <td>
                      <b>{mouvement.produit.numero_serie ?? 'Produit inconnu'}</b>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                        {mouvement.produit.modele ?? 'Modèle non renseigné'}
                      </div>
                    </td>
                    <td className="mono">
                      {mouvement.produit.code_qr ?? '—'}
                    </td>
                    <td>
                      <Badge tone={qr.tone}>{qr.libelle}</Badge>
                    </td>
                    <td>
                      {mouvement.type === 'VENTE'
                        ? mouvement.canal_libelle
                        : mouvement.type_libelle}
                    </td>
                    <td>{formaterDate(mouvement.date)}</td>
                    <td>{mouvement.region ?? '—'}</td>
                    <td>{acteurPrincipal(mouvement)}</td>
                    <td>
                      <Badge tone={facture.tone}>{facture.libelle}</Badge>
                    </td>
                    <td>
                      <Badge tone={tonStatut(mouvement)}>
                        {mouvement.statut_libelle}
                      </Badge>
                      {bloque && (
                        <div
                          style={{
                            color: 'var(--danger-text)',
                            fontSize: 10,
                            fontWeight: 700,
                            marginTop: 3,
                          }}
                        >
                          Validation bloquée
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>

      <div
        className="row"
        style={{
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: 12,
        }}
      >
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>
          {total} mouvement(s) — page {page} / {totalPages}
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn"
            disabled={page <= 1 || chargement}
            onClick={() => setPage((valeur) => Math.max(1, valeur - 1))}
          >
            Précédent
          </button>
          <button
            type="button"
            className="btn"
            disabled={page >= totalPages || chargement}
            onClick={() => setPage((valeur) => valeur + 1)}
          >
            Suivant
          </button>
        </div>
      </div>

      {selection && qrSelection && (
        <Modal
          title={`Fiche mouvement — ${selection.type_libelle}`}
          onClose={fermerFiche}
          size="wide"
        >
          {detailChargement && (
            <p style={{ marginTop: 0 }}>Chargement de la fiche…</p>
          )}
          {detailErreur && (
            <p role="alert" style={{ color: 'var(--warn-text)' }}>
              {detailErreur}
            </p>
          )}

          {qrSelection.tone === 'red' && (
            <div
              role="alert"
              style={{
                border: '1px solid var(--danger-border)',
                background: 'var(--danger-bg)',
                color: 'var(--danger-text)',
                padding: 10,
                borderRadius: 8,
                marginBottom: 14,
                fontSize: 12,
              }}
            >
              <strong>{qrSelection.libelle} — validation bloquée.</strong>{' '}
              {qrSelection.detail}
            </div>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 18,
            }}
          >
            <section>
              <h3 style={{ marginTop: 0, fontSize: 13 }}>Mouvement</h3>
              <table style={{ fontSize: 12 }}>
                <tbody>
                  {[
                    ['Type', selection.type_libelle],
                    ['Canal', selection.canal_libelle ?? '—'],
                    ['Date', formaterDate(selection.date)],
                    ['Région', selection.region ?? '—'],
                    ['Localisation', selection.adresse ?? '—'],
                    ['Agent', selection.agent?.nom ?? '—'],
                    ['Revendeur', selection.revendeur?.nom ?? '—'],
                    ['Ménage', selection.menage?.nom ?? '—'],
                    ['Entrepôt', selection.entrepot?.nom ?? '—'],
                    ['Motif', selection.motif ?? '—'],
                  ].map(([libelle, valeur]) => (
                    <tr key={libelle}>
                      <td
                        style={{
                          border: 0,
                          padding: 3,
                          color: 'var(--muted)',
                        }}
                      >
                        {libelle}
                      </td>
                      <td style={{ border: 0, padding: 3 }}>{valeur}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <h3 style={{ fontSize: 13 }}>Pièce / facture de paiement</h3>
              {selection.type === 'RETOUR' || selection.type === 'REBUT' ? (
                <p style={{ marginTop: 0, fontSize: 12 }}>
                  Non applicable pour un {selection.type_libelle.toLowerCase()}.
                </p>
              ) : selection.facture_paiement_url ? (
                <p style={{ marginTop: 0, fontSize: 12 }}>
                  <Badge tone="green">Fournie</Badge>{' '}
                  <a
                    href={selection.facture_paiement_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Ouvrir la facture
                  </a>
                </p>
              ) : (
                <p style={{ marginTop: 0, fontSize: 12, color: 'var(--danger-text)' }}>
                  <Badge tone="red">Manquante</Badge> Aucune facture de
                  paiement fournie pour ce mouvement.
                </p>
              )}
            </section>

            <section>
              <h3 style={{ marginTop: 0, fontSize: 13 }}>Produit</h3>
              <table style={{ fontSize: 12 }}>
                <tbody>
                  {[
                    ['Modèle / désignation', selection.produit.modele ?? '—'],
                    ['Numéro de série', selection.produit.numero_serie ?? '—'],
                    ['Code QR', selection.produit.code_qr ?? '—'],
                    ['Statut QR', selection.produit.statut_qr ?? '—'],
                    ['Lot', selection.produit.lot ?? '—'],
                    ['Entrepôt', selection.produit.entrepot ?? '—'],
                  ].map(([libelle, valeur]) => (
                    <tr key={libelle}>
                      <td
                        style={{
                          border: 0,
                          padding: 3,
                          color: 'var(--muted)',
                        }}
                      >
                        {libelle}
                      </td>
                      <td style={{ border: 0, padding: 3 }}>{valeur}</td>
                    </tr>
                  ))}
                  <tr>
                    <td
                      style={{ border: 0, padding: 3, color: 'var(--muted)' }}
                    >
                      Contrôle QR
                    </td>
                    <td style={{ border: 0, padding: 3 }}>
                      <Badge tone={qrSelection.tone}>
                        {qrSelection.libelle}
                      </Badge>
                      <div
                        style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}
                      >
                        {qrSelection.detail}
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td
                      style={{ border: 0, padding: 3, color: 'var(--muted)' }}
                    >
                      Statut de vérification
                    </td>
                    <td style={{ border: 0, padding: 3 }}>
                      <Badge tone={tonStatut(selection)}>
                        {selection.statut_libelle}
                      </Badge>
                    </td>
                  </tr>
                </tbody>
              </table>

              <h3 style={{ fontSize: 13 }}>Anomalies liées</h3>
              {!selection.anomalies.length && (
                <p style={{ marginTop: 0, fontSize: 12, color: 'var(--success-text)' }}>
                  Aucune anomalie active sur ce mouvement.
                </p>
              )}
              {selection.anomalies.map((anomalie) => (
                <div
                  key={anomalie.id}
                  style={{
                    border: '1px solid var(--line)',
                    borderRadius: 8,
                    padding: 8,
                    marginBottom: 8,
                    fontSize: 12,
                  }}
                >
                  <div
                    className="row"
                    style={{ justifyContent: 'space-between', gap: 8 }}
                  >
                    <strong>{anomalie.type_libelle}</strong>
                    <Badge tone={tonGravite(anomalie.niveau_gravite)}>
                      {anomalie.active ? 'Active' : 'Résolue'}
                    </Badge>
                  </div>
                  <div style={{ marginTop: 4 }}>{anomalie.description}</div>
                  <div
                    style={{ fontSize: 10, color: 'var(--muted)', marginTop: 4 }}
                  >
                    Détectée le {formaterDate(anomalie.date_detection)}
                  </div>
                </div>
              ))}
            </section>
          </div>
        </Modal>
      )}
    </>
  );
}
