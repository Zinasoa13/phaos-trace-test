import { normaliserSexe } from '../../utils/normaliserSexe';

interface SexeBadgeProps {
  valeur?: string | null;
}

/**
 * Badge accessible affichant le symbole universel du sexe (♀ / ♂).
 * Le libellé complet est exposé via `title` et `aria-label`.
 */
export default function SexeBadge({ valeur }: SexeBadgeProps) {
  const { code, symbole, libelle } = normaliserSexe(valeur);

  const palette =
    code === 'FEMME'
      ? {
          background: 'var(--chip-pink-bg)',
          border: '1px solid var(--chip-border)',
          color: 'var(--chip-pink-text)',
        }
      : code === 'HOMME'
        ? {
            background: 'var(--chip-blue-bg)',
            border: '1px solid var(--chip-border)',
            color: 'var(--chip-blue-text)',
          }
        : {
            background: 'var(--chip-grey-bg)',
            border: '1px solid var(--chip-border)',
            color: 'var(--chip-grey-text)',
          };

  return (
    <span
      role="img"
      aria-label={libelle}
      title={libelle}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 28,
        height: 28,
        borderRadius: '50%',
        fontWeight: 700,
        fontSize: 17,
        lineHeight: 1,
        ...palette,
      }}
    >
      {symbole}
    </span>
  );
}
