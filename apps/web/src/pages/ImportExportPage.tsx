import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import SexeBadge from '../components/ui/SexeBadge';
import QrCodesTab from '../components/importexport/QrCodesTab';
import DistributionTab from '../components/importexport/DistributionTab';
import ClientsMinistereTable from '../components/clients/ClientsMinistereTable';
import DonneesManquantesPanel from '../components/imports/DonneesManquantesPanel';
import {
  deleteImportFile,
  fetchImportHistory,
  uploadClientsInstitutionnelsFile,
  uploadMenagesImportFile,
  type ImportClientsInstitutionnelsResult,
  type ImportHistoryItem,
  type ImportMenagesResult,
  type TypeClientInstitutionnel,
} from '../services/imports.api';
import {
  distributionsApi,
  type DistributionItem,
} from '../services/distributions.api';
import { listerProjets, type Projet } from '../services/projets.api';

export default function ImportExportPage() {
  const [history, setHistory] = useState<ImportHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  // `?mode=clients&q=…` : ouverture depuis le lien « Corriger » d'une anomalie client.
  const [searchParams] = useSearchParams();
  const [importMode, setImportMode] = useState<'produits' | 'menages' | 'clients'>(() =>
    searchParams.get('mode') === 'clients' ? 'clients' : 'produits',
  );
  const [rafraichissementClients, setRafraichissementClients] = useState(0);
  const [clientTypeDefaut, setClientTypeDefaut] = useState<'' | TypeClientInstitutionnel>('');
  const [clientsSummary, setClientsSummary] = useState<ImportClientsInstitutionnelsResult | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [menagesSummary, setMenagesSummary] = useState<ImportMenagesResult | null>(null);
  const [distributions, setDistributions] = useState<DistributionItem[]>([]);
  const [projets, setProjets] = useState<Projet[]>([]);
  const [distributionId, setDistributionId] = useState('');
  const [projetId, setProjetId] = useState('');
  const [referentielLoading, setReferentielLoading] = useState(false);
  const [referentielError, setReferentielError] = useState('');

  const refresh = async () => {
    setHistoryLoading(true);
    try { setHistory(await fetchImportHistory()); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Erreur de chargement de l’historique'); }
    finally { setHistoryLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);

  // Charge les distributions et projets nécessaires au chaînage
  // Ménage → Distribution → Projet → Ministère.
  useEffect(() => {
    if (importMode !== 'menages') return;
    let actif = true;
    setReferentielLoading(true);
    setReferentielError('');
    Promise.all([distributionsApi.lister(), listerProjets()])
      .then(([distributionsChargees, projetsCharges]) => {
        if (!actif) return;
        setDistributions(distributionsChargees);
        setProjets(projetsCharges);
      })
      .catch((e: unknown) => {
        if (actif) {
          setReferentielError(
            e instanceof Error
              ? e.message
              : 'Chargement des distributions et des projets impossible.',
          );
        }
      })
      .finally(() => {
        if (actif) setReferentielLoading(false);
      });
    return () => {
      actif = false;
    };
  }, [importMode]);

  const projetSelectionne = projets.find((p) => p.id === projetId);
  const projetsDeLaDistribution = distributionId
    ? projets.filter((p) => p.distribution_id === distributionId)
    : [];

  const choisirDistribution = (id: string) => {
    setDistributionId(id);
    const projet =
      projets.find((p) => p.id === projetId && p.distribution_id === id) ??
      projets.find((p) => p.distribution_id === id);
    setProjetId(projet?.id ?? '');
  };

  const choisirProjet = (id: string) => {
    setProjetId(id);
    const projet = projets.find((p) => p.id === id);
    if (projet?.distribution_id) setDistributionId(projet.distribution_id);
  };

  const importFile = async () => {
    if (!file) return;
    if (importMode === 'menages' && (!distributionId || !projetId)) {
      setError(
        'Sélectionnez la distribution et le projet auxquels rattacher les ménages importés.',
      );
      return;
    }
    setBusy(true); setError(''); setMessage('');
    try {
      if (importMode === 'clients') {
        const result = await uploadClientsInstitutionnelsFile(
          file,
          clientTypeDefaut || undefined,
        );
        setClientsSummary(result);
        setRafraichissementClients((n) => n + 1);
        setMenagesSummary(null);
        setMessage(
          `Import des Ministères terminé : ${result.comptes_crees} compte(s) créé(s) et synchronisé(s) (${result.lignes_en_erreur} erreur(s)).`,
        );
      } else if (importMode === 'menages') {
        const result = await uploadMenagesImportFile(file, {
          distributionId,
          projetId,
        });
        setMenagesSummary(result);
        setClientsSummary(null);
        setMessage(
          `Import ménages terminé : ${result.menages_crees} créé(s), ${result.menages_lies_ou_mis_a_jour} lié(s)/mis à jour (${result.lignes_invalides} erreur(s)) — distribution : ${result.distribution_nom} ; projet : ${result.projet_titre}.`,
        );
      }
      setFile(null);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Échec de l’import'); }
    finally { setBusy(false); }
  };

  const handleDeleteImport = async (item: ImportHistoryItem) => {
    const label = item.type_import === 'menages' ? 'ménages' : 'produits';
    if (
      !window.confirm(
        `Supprimer l'import "${item.nom_fichier}" (${label}) et toutes les données associées ?`,
      )
    ) {
      return;
    }
    setDeletingId(item.id);
    setError('');
    setMessage('');
    try {
      const deleted = await deleteImportFile(item.id);
      if (menagesSummary?.import_id === item.id) setMenagesSummary(null);
      setMessage(
        `Import "${deleted.nom_fichier}" supprimé (${deleted.menages_supprimes} ménage(s), ${deleted.produits_supprimes} produit(s)).`,
      );
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Échec de la suppression');
    } finally {
      setDeletingId(null);
    }
  };

  return <WorkspaceLayout tag="· COOKTRACE — Import / Export">
    <h1>Import / Export</h1><p className="sub">Importez un fichier Excel ou CSV, vérifiez son empreinte puis relisez les lignes et leur conformité.</p>
    {error && <p role="alert" style={{ color: 'var(--danger-text)' }}>{error}</p>}{message && <p role="status" style={{ color: 'var(--success-text)', overflowWrap: 'anywhere' }}>{message}</p>}
    <section className="card import-upload-card" style={{ padding: 20, marginBottom: 20 }}><h2>Nouvel import</h2>
      <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
        <label><input type="radio" name="importMode" checked={importMode === 'produits'} onChange={() => setImportMode('produits')} /> Produits</label>
        <label><input type="radio" name="importMode" checked={importMode === 'menages'} onChange={() => setImportMode('menages')} /> Ménages (Faritra, Distrika, Kaominina, Fokontany, N°, Numéro de série, Anarana, Lahy/Vavy, Asa fanao, CIN, Téléphone, Adiresy, Lehibe, Ankizy, Sonia)</label>
        <label><input type="radio" name="importMode" checked={importMode === 'clients'} onChange={() => setImportMode('clients')} /> Clients Ministère</label>
      </div>
      {importMode !== 'produits' && (
        <label>Fichier (.xlsx, .xls, .csv) <input type="file" accept=".xlsx,.xls,.csv" onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>
      )}
      {importMode === 'menages' && (
        <div style={{ marginTop: 14 }}>
          <p className="sub" style={{ marginTop: 0, marginBottom: 8 }}>
            Chaînage obligatoire : chaque ménage importé sera rattaché à la distribution et au projet sélectionnés,
            puis au Ministère du projet.
          </p>
          {referentielError && <p role="alert" style={{ color: 'var(--danger-text)' }}>{referentielError}</p>}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label>
              Distribution ciblée *
              <select
                value={distributionId}
                onChange={(e) => choisirDistribution(e.target.value)}
                disabled={referentielLoading}
                style={{ display: 'block', width: '100%', marginTop: 4 }}
              >
                <option value="">— Sélectionner une distribution —</option>
                {distributions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nom_projet} — {d.region} — {new Date(d.date_distribution).toLocaleDateString('fr-FR')}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Projet ciblé *
              <select
                value={projetId}
                onChange={(e) => choisirProjet(e.target.value)}
                disabled={referentielLoading || !projets.length}
                style={{ display: 'block', width: '100%', marginTop: 4 }}
              >
                <option value="">— Sélectionner un projet —</option>
                {projets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.titre} {p.regions?.length ? `(${p.regions.join(', ')})` : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {referentielLoading && <p className="sub">Chargement des distributions et des projets…</p>}
          {!referentielLoading && !distributions.length && (
            <p className="sub">Aucune distribution disponible. Créez d’abord une distribution et un projet rattaché.</p>
          )}
          {distributionId && !projetsDeLaDistribution.length && (
            <p role="alert" style={{ color: 'var(--warn-text)' }}>
              Aucun projet n’est rattaché à cette distribution. Rattachez un projet à la distribution avant d’importer les ménages.
            </p>
          )}
          {projetSelectionne && (
            <p className="sub" style={{ marginBottom: 0 }}>
              Régions du projet : <strong>{projetSelectionne.regions?.join(', ') || 'non renseignées'}</strong>
              {projetSelectionne.nom_ministere ? <> — Ministère : <strong>{projetSelectionne.nom_ministere}</strong></> : null}
              {projetSelectionne.nom_bailleur ? <> — Ministère : <strong>{projetSelectionne.nom_bailleur}</strong></> : null}
            </p>
          )}
        </div>
      )}
      {importMode === 'produits' && (
        <div className="callout" style={{ marginTop: 12 }}>
          L’import des produits est un brouillon jusqu’à la génération des QR codes et à la validation.
          <Link className="btn primary" to="/admin/produits" style={{ marginLeft: 12 }}>Ouvrir la section Produits</Link>
        </div>
      )}
      {importMode === 'clients' && (
        <div style={{ marginTop: 12 }}>
          <p className="sub" style={{ marginTop: 0, marginBottom: 8 }}>
            Colonnes attendues : type (MINISTERE), nom, nom_responsable, contact, adresse, email.
            Les champs nom_projet et régions restent libres jusqu&apos;au rattachement d&apos;un projet.
          </p>
          <label>
            Type par défaut (si absent du fichier)
            <select
              value={clientTypeDefaut}
              onChange={(e) => setClientTypeDefaut(e.target.value as '' | TypeClientInstitutionnel)}
              style={{ display: 'block', marginTop: 4 }}
            >
              <option value="">Détecter depuis le fichier</option>
              <option value="MINISTERE">Ministère</option>
            </select>
          </label>
        </div>
      )}
      {importMode !== 'produits' && (
        <button className="btn" disabled={!file || busy || (importMode === 'menages' && (!distributionId || !projetId))} onClick={() => void importFile()} style={{ marginTop: 14 }}>{busy ? 'Import en cours…' : 'Importer et analyser'}</button>
      )}
    </section>
    {clientsSummary && (
      <section className="card" style={{ padding: 20, marginBottom: 20 }} aria-label="Bilan import clients institutionnels">
        <h2>Bilan d&apos;importation des Ministères</h2>
        <p style={{ marginTop: 0 }}>
          <strong>{clientsSummary.comptes_crees}</strong> compte(s) créé(s) sur {clientsSummary.total_lignes} ligne(s)
        </p>
        <DonneesManquantesPanel
          elements={clientsSummary.donnees_manquantes}
          nature="client(s) incomplet(s)"
          total={clientsSummary.comptes_crees}
        />
        {clientsSummary.clients.length > 0 && (
          <table className="table" style={{ width: '100%', marginBottom: 12 }}>
            <thead>
              <tr>
                <th>Type</th>
                <th>Organisation</th>
                <th>Responsable</th>
                <th>Email</th>
                <th>ID Dolibarr</th>
                <th>Abonnement</th>
              </tr>
            </thead>
            <tbody>
              {clientsSummary.clients.map((c) => (
                <tr key={c.organization_id}>
                  <td>{c.type}</td>
                  <td>{c.nom}</td>
                  <td>{c.nom_responsable}</td>
                  <td>{c.email}</td>
                  <td><code>{c.dolibarr_tiers_id || 'En attente'}</code></td>
                  <td>{c.statut_abonnement}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {clientsSummary.erreurs.length > 0 && (
          <div role="alert" style={{ color: 'var(--danger-text)', fontSize: '0.875rem', background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', borderRadius: 8, padding: 12 }}>
            <strong>Lignes ignorées ou rejetées ({clientsSummary.erreurs.length}) :</strong>
            <ul style={{ marginBottom: 0 }}>
              {clientsSummary.erreurs.map((err, idx) => (
                <li key={`${err.ligne}-${idx}`}>
                  Ligne {err.ligne}{err.email ? ` (${err.email})` : err.nom ? ` (${err.nom})` : ''} : {err.motif}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    )}
    {importMode === 'clients' && (
      <ClientsMinistereTable
        rechercheInitiale={searchParams.get('q') ?? ''}
        rafraichissement={rafraichissementClients}
      />
    )}
    {menagesSummary && (
      <section className="card" style={{ padding: 20, marginBottom: 20 }} aria-label="Bilan import ménages">
        <h2>Bilan d&apos;importation des ménages</h2>
        <p style={{ marginTop: 0 }}>
          Distribution : <strong>{menagesSummary.distribution_nom}</strong> ({menagesSummary.distribution_region})
          {' '}— Projet : <strong>{menagesSummary.projet_titre}</strong>
          {menagesSummary.projet_regions?.length ? (
            <> — Régions du projet : {menagesSummary.projet_regions.join(', ')}</>
          ) : null}
          {menagesSummary.ministere_nom ? <> — Ministère : {menagesSummary.ministere_nom}</> : null}
          {menagesSummary.bailleur_nom ? <> — Ministère : {menagesSummary.bailleur_nom}</> : null}
        </p>
        <p style={{ marginTop: 0 }}>
          Feuille(s) détectée(s) : <strong>{menagesSummary.feuilles_detectees?.join(', ') || 'aucune'}</strong>
          {menagesSummary.colonnes_detectees?.length ? (
            <> — Colonnes reconnues : {menagesSummary.colonnes_detectees.join(', ')}</>
          ) : null}
        </p>
        <div className="import-summary" style={{ marginBottom: 14 }}>
          <article className="card"><span>Lignes traitées</span><strong>{menagesSummary.total_lignes}</strong></article>
          <article className="card"><span>Ménages créés</span><strong className="metric-green">{menagesSummary.menages_crees}</strong></article>
          <article className="card"><span>Ménages liés / mis à jour</span><strong>{menagesSummary.menages_lies_ou_mis_a_jour}</strong></article>
          <article className="card"><span>Achats validés</span><strong className="metric-green">{menagesSummary.achats_valides}</strong></article>
          <article className="card"><span>Achats non validés</span><strong className="metric-amber">{menagesSummary.achats_non_valides}</strong></article>
          <article className="card"><span>Lignes en erreur</span><strong className="metric-red">{menagesSummary.lignes_invalides}</strong></article>
        </div>
        <DonneesManquantesPanel
          elements={menagesSummary.donnees_manquantes}
          nature="ménage(s) incomplet(s)"
          total={menagesSummary.menages_crees + menagesSummary.menages_lies_ou_mis_a_jour}
        />
        {menagesSummary.menages.length > 0 && (
          <div style={{ overflowX: 'auto', marginBottom: 12 }}>
            <table>
              <thead>
                <tr>
                  <th>Ligne</th><th>Feuille</th><th>N°</th><th>N° de série</th>
                  <th>Nom et prénoms du chef de ménage</th><th>Sexe</th>
                  <th>Région (Faritra)</th><th>District (Distrika)</th><th>Commune (Kaominina)</th>
                  <th>Fokontany</th><th>Profession (Asa fanao)</th><th>Type de foyer</th><th>CIN</th>
                  <th>Téléphone</th><th>Adresse détaillée</th>
                  <th>Personnes</th><th>Adultes (Lehibe)</th><th>Enfants (Ankizy)</th>
                  <th>Sonia</th><th>Achat</th>
                </tr>
              </thead>
              <tbody>
                {menagesSummary.menages.map((m) => (
                  <tr key={`${m.ligne}-${m.menage}`}>
                    <td>{m.ligne}</td>
                    <td>{m.feuille ?? '-'}</td>
                    <td>{m.numero_ordre ?? '-'}</td>
                    <td className="mono">{m.numero_serie ?? '-'}</td>
                    <td>{m.nom_chef_menage || m.nom}</td>
                    <td><SexeBadge valeur={m.sexe || m.lahy_vavy} /></td>
                    <td>{m.region ?? m.faritra ?? '-'}</td>
                    <td>{m.district ?? m.distrika ?? '-'}</td>
                    <td>{m.commune ?? m.kaominina ?? '-'}</td>
                    <td>{m.village ?? m.fokontany ?? '-'}</td>
                    <td>{m.situation_professionnelle ?? m.asa_fanao ?? '-'}</td>
                    <td>{m.type_foyer || <span style={{ color: '#dc2626', fontWeight: 700 }}>Manquant</span>}</td>
                    <td className="mono">{m.cin ?? m.laharan_ny_karapanondro ?? '-'}</td>
                    <td className="mono">{m.telephone ?? m.laharana_telefaonina ?? '-'}</td>
                    <td>{m.adresse ?? m.adiresy_mazava ?? '-'}</td>
                    <td>{m.nombre_personnes ?? m.isan_ny_ao_an_trano ?? '-'}</td>
                    <td>{m.nombre_adultes ?? m.lehibe ?? '-'}</td>
                    <td>{m.nombre_enfants ?? m.ankizy ?? '-'}</td>
                    <td>{m.observations ?? m.sonia ?? '-'}</td>
                    <td>{m.statut_achat_libelle ?? (m.achat_validee ? 'validée' : 'non validée')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {menagesSummary.erreurs.length > 0 && (
          <div role="alert" style={{ color: 'var(--danger-text)', fontSize: '0.85rem' }}>
            <strong>Anomalies par ligne :</strong>
            <ul>
              {menagesSummary.erreurs.map((err) => (
                <li key={err.numero_ligne}>
                  Ligne {err.numero_ligne} : {err.erreurs.join(' | ')}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    )}
    <section className="card" style={{ padding: 20 }}><h2>Historique des imports</h2><div style={{ overflowX: 'auto' }}><table><thead><tr><th>Fichier</th><th>Type</th><th>SHA-256</th><th>Lignes</th><th>Statut</th><th>Date</th><th>Actions</th></tr></thead><tbody>
      {history.map(item => {
        const estMenages = item.type_import === 'menages';
        return (
          <tr key={item.id}>
            <td>{item.nom_fichier}</td>
            <td>{estMenages ? 'Ménages' : 'Produits'}</td>
            <td style={{ maxWidth: 260, overflowWrap: 'anywhere' }}>{item.empreinte_fichier}</td>
            <td>{item.nombre_lignes}</td>
            <td>{item.statut}</td>
            <td>{new Date(item.date_creation).toLocaleString()}</td>
            <td>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                {estMenages ? (
                  <Link to={`/admin/menages?lot=${item.id}`}>Voir les ménages</Link>
                ) : (
                  <Link to={`/admin/imports/${item.id}/review`}>Ouvrir l’aperçu</Link>
                )}
                <button
                  type="button"
                  onClick={() => void handleDeleteImport(item)}
                  disabled={deletingId === item.id}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: 'var(--danger-text)',
                    cursor: deletingId === item.id ? 'not-allowed' : 'pointer',
                    fontWeight: 600,
                    fontSize: 'inherit',
                  }}
                >
                  {deletingId === item.id ? 'Suppression…' : 'Supprimer'}
                </button>
              </div>
            </td>
          </tr>
        );
      })}
      {!history.length && <tr><td colSpan={7} className="empty-cell">{historyLoading ? 'Chargement de l’historique…' : 'Aucun fichier importé.'}</td></tr>}</tbody></table></div>
    </section>
    {/* Section Import / Export → DISTRIBUTIONS : enregistrement et suivi terrain */}
    <section style={{ marginTop: 20 }} aria-label="Distributions terrain">
      <DistributionTab />
    </section>
    {/* Section Import / Export → QR CODES : données exclusivement issues de la base */}
    <section className="card qr-codes-section" style={{ padding: 20, marginTop: 20 }} aria-label="QR CODES">
      <h2>QR CODES</h2>
      <QrCodesTab />
    </section>
  </WorkspaceLayout>;
}
