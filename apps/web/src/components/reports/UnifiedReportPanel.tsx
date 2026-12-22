import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Printer, RefreshCw } from 'lucide-react';
import {
  obtenirRapportUnifie,
  telechargerRapportUnifie,
  type ExportRapportFormat,
  type TypeRapport,
  type UnifiedReportData,
  type UnifiedReportFilters,
  type UnifiedReportRegion,
} from '../../services/reports.service';
import { listEnterprises, listOrganizations } from '../../services/entreprises.service';
import { listerProjets } from '../../services/projets.api';
import { useAuthStore } from '../../store/auth.store';
import EnterpriseSalesReportView from './EnterpriseSalesReportView';
import MinistryDistributionReportView from './MinistryDistributionReportView';

interface UnifiedReportPanelProps {
  /** Type de rapport contrôlé par le parent (page Rapport). */
  typeRapport?: TypeRapport;
  /** Type initial pour les dashboards qui ne pilotent pas le filtre. */
  initialType?: TypeRapport;
}

interface OptionPerimetre {
  id: string;
  libelle: string;
  /** Ministère de rattachement (projets uniquement). */
  ministereId?: string | null;
}

const LIBELLES_MODELE: Record<TypeRapport, string> = {
  ENTREPRISE: 'Rapport des ventes et résultats (Entreprise)',
  MINISTERE: 'Rapport consolidé des distributions (Ministère)',
};

function roleType(role: string | null): TypeRapport {
  return (role ?? '').toUpperCase() === 'MINISTERE' ? 'MINISTERE' : 'ENTREPRISE';
}

function formaterDate(valeur: string): string {
  const [annee, mois, jour] = valeur.split('-');
  return annee && mois && jour ? `${jour}/${mois}/${annee}` : valeur;
}

function libellePeriode(dateDebut: string, dateFin: string): string {
  if (dateDebut && dateFin) return `${formaterDate(dateDebut)} – ${formaterDate(dateFin)}`;
  if (dateDebut) return `depuis le ${formaterDate(dateDebut)}`;
  if (dateFin) return `jusqu’au ${formaterDate(dateFin)}`;
  return 'toute la période';
}

export default function UnifiedReportPanel({
  typeRapport: typeRapportControle,
  initialType,
}: UnifiedReportPanelProps) {
  const role = useAuthStore((state) => state.role);
  const organisationId = useAuthStore((state) => state.user?.id_organisation ?? null);
  const roleNormalise = (role ?? '').toUpperCase();
  const estSuperAdmin = roleNormalise === 'SUPERADMIN';
  const [typeInterne, setTypeInterne] = useState<TypeRapport>(
    initialType ?? roleType(role),
  );
  const typeRapport = typeRapportControle ?? typeInterne;

  const [region, setRegion] = useState('');
  const [dateDebut, setDateDebut] = useState('');
  const [dateFin, setDateFin] = useState('');
  const [projetId, setProjetId] = useState('');
  const [entrepriseId, setEntrepriseId] = useState('');
  const [ministereId, setMinistereId] = useState('');
  const [ministeres, setMinisteres] = useState<OptionPerimetre[]>([]);
  const [erreurListes, setErreurListes] = useState('');
  const [entreprises, setEntreprises] = useState<OptionPerimetre[]>([]);
  const [projets, setProjets] = useState<OptionPerimetre[]>([]);
  const [rapport, setRapport] = useState<UnifiedReportData | null>(null);
  const [regionsReference, setRegionsReference] = useState<UnifiedReportRegion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [exporting, setExporting] = useState<ExportRapportFormat | null>(null);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const regionsRequestId = useRef(0);

  // Référentiels des listes « Entreprises » / « Projet ».
  useEffect(() => {
    let annule = false;
    const signalerErreur = (cause: unknown, cible: string) => {
      if (annule) return;
      setErreurListes(
        `Impossible de charger la liste des ${cible} : ${cause instanceof Error ? cause.message : 'erreur inconnue'}`,
      );
    };
    if (estSuperAdmin && typeRapport === 'ENTREPRISE') {
      listEnterprises()
        .then((reponse) => {
          if (annule) return;
          setErreurListes('');
          setEntreprises(
            (reponse.data ?? [])
              .map((org) => ({ id: org.id, libelle: org.name ?? org.code ?? org.id }))
              .sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr-FR')),
          );
        })
        .catch((cause: unknown) => signalerErreur(cause, 'entreprises'));
    }
    if (estSuperAdmin && typeRapport === 'MINISTERE') {
      listOrganizations('MINISTERE')
        .then((reponse) => {
          if (annule) return;
          setErreurListes('');
          setMinisteres(
            (reponse.data ?? [])
              .map((org) => ({ id: org.id, libelle: org.name ?? org.code ?? org.id }))
              .sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr-FR')),
          );
        })
        .catch((cause: unknown) => signalerErreur(cause, 'ministères'));
    }
    if (typeRapport === 'MINISTERE' && (estSuperAdmin || roleNormalise === 'MINISTERE')) {
      listerProjets()
        .then((liste) => {
          if (annule) return;
          setProjets(
            liste
              .filter((projet) => estSuperAdmin || projet.ministere_id === organisationId)
              .map((projet) => ({ id: projet.id, libelle: projet.titre, ministereId: projet.ministere_id ?? null }))
              .sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr-FR')),
          );
        })
        .catch(() => undefined);
    }
    return () => {
      annule = true;
    };
  }, [estSuperAdmin, roleNormalise, typeRapport, organisationId, refreshKey]);

  const filtreBase: UnifiedReportFilters = useMemo(
    () => ({
      type_rapport: typeRapport,
      date_debut: dateDebut || undefined,
      date_fin: dateFin || undefined,
      projet_id: typeRapport === 'MINISTERE' ? projetId || undefined : undefined,
      entreprise_id:
        typeRapport === 'ENTREPRISE' ? entrepriseId || undefined : undefined,
      ministere_id:
        typeRapport === 'MINISTERE' && estSuperAdmin ? ministereId || undefined : undefined,
    }),
    [typeRapport, dateDebut, dateFin, projetId, entrepriseId, ministereId, estSuperAdmin],
  );

  const filtre: UnifiedReportFilters = useMemo(
    () => ({ ...filtreBase, region: region || undefined }),
    [filtreBase, region],
  );

  useEffect(() => {
    const currentRequestId = ++requestId.current;
    let annule = false;

    const charger = async () => {
      if (annule || currentRequestId !== requestId.current) return;
      setLoading(true);
      setError('');

      try {
        const data = await obtenirRapportUnifie(filtre);
        if (annule || currentRequestId !== requestId.current) return;
        setRapport(data);
        // Sans région, la réponse porte déjà l'intégralité des régions.
        if (!region) setRegionsReference(data.regions);
      } catch (cause: unknown) {
        if (annule || currentRequestId !== requestId.current) return;
        setError(
          cause instanceof Error ? cause.message : 'Impossible de charger le rapport.',
        );
      } finally {
        if (!annule && currentRequestId === requestId.current) {
          setLoading(false);
        }
      }
    };

    void Promise.resolve().then(charger);

    return () => {
      annule = true;
      if (currentRequestId === requestId.current) requestId.current += 1;
    };
  }, [filtre, region, refreshKey]);

  useEffect(() => {
    const refresh = () => setRefreshKey((current) => current + 1);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 30_000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  // Référentiel régional non filtré : le graphique et la liste des régions
  // restent complets même lorsqu'une région est sélectionnée.
  useEffect(() => {
    const currentRequestId = ++regionsRequestId.current;
    let annule = false;

    const charger = async () => {
      try {
        const data = await obtenirRapportUnifie(filtreBase);
        if (!annule && currentRequestId === regionsRequestId.current) {
          setRegionsReference(data.regions);
        }
      } catch {
        // Le rapport principal affiche déjà l'erreur éventuelle.
      }
    };

    void Promise.resolve().then(charger);

    return () => {
      annule = true;
    };
  }, [filtreBase, refreshKey]);

  const exporter = async (format: ExportRapportFormat) => {
    setExporting(format);
    setError('');
    try {
      await telechargerRapportUnifie(filtre, format);
    } catch (cause: unknown) {
      setError(
        cause instanceof Error ? cause.message : 'Impossible d’exporter le rapport.',
      );
    } finally {
      setExporting(null);
    }
  };

  const regionsOptions = useMemo(() => {
    const noms = new Set(regionsReference.map((entree) => entree.region));
    if (region) noms.add(region);
    return Array.from(noms).sort((a, b) => a.localeCompare(b, 'fr-FR'));
  }, [regionsReference, region]);

  const filtreActif = Boolean(region || dateDebut || dateFin || projetId || entrepriseId || ministereId);

  const basculerRegion = (valeur: string) => {
    setRegion((precedente) => (precedente === valeur ? '' : valeur));
  };

  const modelesDisponibles: TypeRapport[] =
    typeRapportControle || !estSuperAdmin ? [typeRapport] : ['ENTREPRISE', 'MINISTERE'];

  const periode = libellePeriode(dateDebut, dateFin);
  const portee =
    typeRapport === 'ENTREPRISE'
      ? estSuperAdmin
        ? (entreprises.find((e) => e.id === entrepriseId)?.libelle ?? 'toutes les entreprises')
        : 'votre entreprise'
      : (projets.find((p) => p.id === projetId)?.libelle ??
        (estSuperAdmin
          ? ministeres.find((m) => m.id === ministereId)?.libelle ?? 'tous les projets'
          : 'projets de votre ministère'));
  const perimetre = `${portee}, ${region || 'toutes les régions'}`;

  return (
    <div style={{ display: 'grid', gap: 0 }}>
      <div
        className="grid g4 no-print"
        style={{
          alignItems: 'end',
          ...(estSuperAdmin && typeRapport === 'MINISTERE'
            ? { gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }
            : {}),
        }}
      >
        {modelesDisponibles.length > 1 && (
        <label className="field">
          Modèle de rapport
          <select
            value={typeRapport}
            disabled={modelesDisponibles.length < 2}
            onChange={(event) => {
              setTypeInterne(event.target.value as TypeRapport);
              setRegion('');
              setProjetId('');
              setEntrepriseId('');
              setMinistereId('');
            }}
          >
            {modelesDisponibles.map((type) => (
              <option key={type} value={type}>
                {LIBELLES_MODELE[type]}
              </option>
            ))}
          </select>
        </label>
        )}

        {typeRapport === 'ENTREPRISE' ? (
          estSuperAdmin ? (
          <label className="field">
            Entreprises
            <select
              value={entrepriseId}
              onChange={(event) => setEntrepriseId(event.target.value)}
            >
              <option value="">Toutes</option>
              {entreprises.map((entreprise) => (
                <option key={entreprise.id} value={entreprise.id}>
                  {entreprise.libelle}
                </option>
              ))}
            </select>
          </label>
          ) : null
        ) : (
          <>
            {estSuperAdmin && (
              <label className="field">
                Ministères
                <select
                  value={ministereId}
                  onChange={(event) => {
                    setMinistereId(event.target.value);
                    setProjetId('');
                  }}
                >
                  <option value="">Tous</option>
                  {ministeres.map((ministere) => (
                    <option key={ministere.id} value={ministere.id}>
                      {ministere.libelle}
                    </option>
                  ))}
                </select>
              </label>
            )}
          <label className="field">
            Projet
            <select value={projetId} onChange={(event) => setProjetId(event.target.value)}>
              <option value="">Tous</option>
              {projets
                .filter((projet) => !ministereId || projet.ministereId === ministereId)
                .map((projet) => (
                <option key={projet.id} value={projet.id}>
                  {projet.libelle}
                </option>
              ))}
            </select>
          </label>
          </>
        )}

        <label className="field">
          Région
          <select value={region} onChange={(event) => setRegion(event.target.value)}>
            <option value="">Toutes</option>
            {regionsOptions.map((nom) => (
              <option key={nom} value={nom}>
                {nom}
              </option>
            ))}
          </select>
        </label>

        <div className="field">
          Période
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              type="date"
              aria-label="Date de début"
              value={dateDebut}
              max={dateFin || undefined}
              onChange={(event) => setDateDebut(event.target.value)}
              style={{ minWidth: 0, flex: 1 }}
            />
            <input
              type="date"
              aria-label="Date de fin"
              value={dateFin}
              min={dateDebut || undefined}
              onChange={(event) => setDateFin(event.target.value)}
              style={{ minWidth: 0, flex: 1 }}
            />
          </div>
        </div>
      </div>

      <div className="row no-print" style={{ margin: '14px 0', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn primary"
          disabled={loading}
          onClick={() => setRefreshKey((current) => current + 1)}
        >
          {loading ? <RefreshCw size={12} /> : null} Générer le rapport
        </button>
        <button
          type="button"
          className="btn dark"
          disabled={!rapport || Boolean(exporting)}
          onClick={() => void exporter('pdf')}
        >
          <Printer size={12} /> {exporting === 'pdf' ? 'Export…' : 'Imprimer / PDF'}
        </button>
        <button
          type="button"
          className="btn"
          disabled={!rapport || Boolean(exporting)}
          onClick={() => void exporter('csv')}
        >
          <Download size={12} /> {exporting === 'csv' ? 'Export…' : 'Exporter CSV (Excel)'}
        </button>
        <button
          type="button"
          className="btn"
          disabled={!rapport || Boolean(exporting)}
          onClick={() => void exporter('xlsx')}
        >
          <Download size={12} /> {exporting === 'xlsx' ? 'Export…' : 'Excel (.xlsx)'}
        </button>
        {filtreActif && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              setRegion('');
              setDateDebut('');
              setDateFin('');
              setProjetId('');
              setEntrepriseId('');
              setMinistereId('');
            }}
          >
            Réinitialiser
          </button>
        )}
        {loading && rapport && (
          <small role="status" className="cell-secondary">
            Mise à jour du rapport…
          </small>
        )}
      </div>

      {erreurListes && (
        <div role="alert" className="section-error" style={{ marginBottom: 12 }}>
          {erreurListes}
        </div>
      )}
      {error && (
        <div role="alert" className="section-error" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}
      {loading && !rapport && <p role="status">Chargement du rapport…</p>}

      {rapport &&
        rapport.type_rapport === typeRapport &&
        (typeRapport === 'ENTREPRISE' ? (
          <EnterpriseSalesReportView
            rapport={rapport}
            regions={regionsReference}
            regionSelectionnee={region}
            onSelectRegion={basculerRegion}
            periode={periode}
            perimetre={perimetre}
          />
        ) : (
          <MinistryDistributionReportView
            rapport={rapport}
            regions={regionsReference}
            regionSelectionnee={region}
            onSelectRegion={basculerRegion}
            periode={periode}
            perimetre={perimetre}
          />
        ))}
    </div>
  );
}
