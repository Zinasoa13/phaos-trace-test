import { Link } from 'react-router-dom';
import type { ElementDonneesManquantes } from '../../services/imports.api';

/**
 * Données manquantes détectées juste après le chargement et l'analyse d'un
 * fichier : chaque produit / ménage / client concerné est nommé avec ses
 * champs vides. Une alerte est aussi envoyée et une anomalie créée par élément.
 */
export default function DonneesManquantesPanel({
  elements,
  nature,
  total,
}: {
  elements?: ElementDonneesManquantes[];
  /** « produit(s) » (lots / lignes du fichier), « ménage(s) », « client(s) ». */
  nature: string;
  total?: number;
}) {
  if (!elements || elements.length === 0) return null;
  return (
    <div
      role="alert"
      style={{
        border: '1px solid #f59e0b',
        background: 'rgba(245, 158, 11, 0.08)',
        borderRadius: 8,
        padding: 12,
        margin: '12px 0',
      }}
    >
      <strong style={{ color: '#b45309' }}>
        Données manquantes : {elements.length} {nature}
        {total ? ` sur ${total}` : ''}
      </strong>
      <p className="cell-secondary" style={{ margin: '4px 0 8px' }}>
        Une alerte a été envoyée et chaque élément figure dans les{' '}
        <Link to="/admin/alertes">anomalies</Link> jusqu'à sa correction.
      </p>
      <ul style={{ margin: 0, paddingLeft: 18, maxHeight: 260, overflowY: 'auto', fontSize: 13 }}>
        {elements.map((element, index) => (
          <li key={`${element.reference}-${index}`}>
            <strong>{element.reference}</strong> : {element.champs.join(', ')}
          </li>
        ))}
      </ul>
    </div>
  );
}
