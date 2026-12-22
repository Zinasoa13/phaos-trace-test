import { useEffect, useMemo, useState } from 'react';
import { listerProjets, type Projet } from '../../services/projets.api';

interface ProjetsInstitutionSelectorProps {
  /** Type de compte institutionnel en cours de création. */
  institution: 'MINISTERE';
  /** Identifiants des projets sélectionnés. */
  selection: string[];
  /** Met à jour la sélection dans le formulaire parent. */
  onChange: (projetIds: string[]) => void;
}

/**
 * Sélection des projets portés par un compte Ministère.
 *
 * Affiche automatiquement l'union des régions des projets cochés, sans
 * ressaisie : la relation est portée côté API par `projets.ministere_id` /
 * `projets.ministere_id`.
 */
export default function ProjetsInstitutionSelector({
  selection,
  onChange,
}: ProjetsInstitutionSelectorProps) {
  const [projets, setProjets] = useState<Projet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let actif = true;
    setLoading(true);
    setError('');

    listerProjets()
      .then((resultat) => {
        if (actif) setProjets(resultat);
      })
      .catch((erreur: unknown) => {
        if (actif) {
          setError(
            erreur instanceof Error
              ? erreur.message
              : 'Chargement des projets impossible.',
          );
        }
      })
      .finally(() => {
        if (actif) setLoading(false);
      });

    return () => {
      actif = false;
    };
  }, []);

  const regionsUnion = useMemo(() => {
    const regions = new Set<string>();
    for (const projet of projets) {
      if (!selection.includes(projet.id)) continue;
      for (const region of projet.regions ?? []) {
        if (region?.trim()) regions.add(region);
      }
    }
    return [...regions].sort((a, b) => a.localeCompare(b, 'fr'));
  }, [projets, selection]);

  const basculer = (projetId: string) => {
    onChange(
      selection.includes(projetId)
        ? selection.filter((id) => id !== projetId)
        : [...selection, projetId],
    );
  };

  return (
    <div
      style={{
        border: '1px solid var(--line)',
        borderRadius: 10,
        padding: '12px 14px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 13, fontWeight: 700 }}>
            Projets rattachés au{' '}
            ministère
          </div>
          <p className="sub" style={{ margin: '2px 0 0' }}>
            Les régions couvertes sont calculées automatiquement à partir des
            projets sélectionnés.
          </p>
        </div>
        <span className="status-pill blue">
          {selection.length}/{projets.length}
        </span>
      </div>

      {loading && <p className="sub">Chargement des projets…</p>}
      {error && (
        <div role="alert" className="section-error">
          {error}
        </div>
      )}
      {!loading && !error && projets.length === 0 && (
        <p className="sub">
          Aucun projet disponible. Créez d’abord un projet dans la section
          « Projets ».
        </p>
      )}

      {!loading && !error && projets.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            gap: 8,
            marginTop: 10,
          }}
        >
          {projets.map((projet) => (
            <label
              key={projet.id}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                fontSize: 13,
              }}
            >
              <input
                type="checkbox"
                checked={selection.includes(projet.id)}
                onChange={() => basculer(projet.id)}
                style={{ marginTop: 3 }}
              />
              <span>
                <strong>{projet.titre}</strong>
                <small className="cell-secondary">
                  {(projet.regions ?? []).length > 0
                    ? (projet.regions ?? []).join(', ')
                    : 'Aucune région'}
                </small>
              </span>
            </label>
          ))}
        </div>
      )}

      <div
        style={{
          marginTop: 12,
          borderTop: '1px solid var(--line)',
          paddingTop: 10,
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: 'var(--muted)',
            letterSpacing: 1,
            textTransform: 'uppercase',
            marginBottom: 6,
          }}
        >
          Régions couvertes ({regionsUnion.length})
        </div>
        {regionsUnion.length === 0 ? (
          <span className="sub">
            Sélectionnez au moins un projet pour afficher les régions.
          </span>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {regionsUnion.map((region) => (
              <span key={region} className="status-pill green">
                {region}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
