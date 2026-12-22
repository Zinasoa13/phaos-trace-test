import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import UnifiedReportPanel from '../../components/reports/UnifiedReportPanel';
import { authenticatedFetch, readApiError } from '../../services/api-client';
import { useAuthStore } from '../../store/auth.store';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

interface OrganizationRecord {
  id: string;
  name: string;
  projet_ids?: string[];
  regions?: string[];
}

export default function MinistryDashboardPage() {
  const organizationId = useAuthStore((state) => state.user?.organisation?.id);
  const [organization, setOrganization] = useState<OrganizationRecord | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void authenticatedFetch(`${API_BASE}/api/v1/organizations`, { method: 'GET' })
      .then(async (response) => {
        if (!response.ok) throw await readApiError(response);
        const body = await response.json();
        const records: OrganizationRecord[] = Array.isArray(body)
          ? body
          : Array.isArray(body?.data)
            ? body.data
            : [];
        if (active) setOrganization(records.find((item) => item.id === organizationId) ?? null);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Périmètre institutionnel indisponible.');
      });
    return () => { active = false; };
  }, [organizationId]);

  return (
    <WorkspaceLayout
      basePath="/institution"
      active="dashboard"
      tag="· PHAOS TRACE — Vision Ministère"
    >
      <header className="page-heading">
        <div>
          <h1>Tableau de bord Ministère</h1>
          <p className="sub">
            Vue agrégée des distributions gratuites et subventionnées, quotas, ménages validés et positions disponibles.
          </p>
        </div>
      </header>
      {error && <div role="alert" className="section-error">{error}</div>}
      {organization && (
        <section className="import-summary" aria-label="Projets institutionnels">
          <article className="card">
            <span>Organisation</span>
            <strong>{organization.name}</strong>
          </article>
          <article className="card">
            <span>Projets rattachés</span>
            <strong>{organization.projet_ids?.length ?? 0}</strong>
          </article>
          <article className="card">
            <span>Régions couvertes</span>
            <strong>{organization.regions?.length ?? 0}</strong>
          </article>
        </section>
      )}
      <UnifiedReportPanel initialType="MINISTERE" />
      <div className="row" style={{ gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
        <Link className="btn primary" to="/institution/carte">
          Voir la cartographie complète
        </Link>
        <Link className="btn" to="/institution/rapports">
          Ouvrir les rapports
        </Link>
      </div>
    </WorkspaceLayout>
  );
}
