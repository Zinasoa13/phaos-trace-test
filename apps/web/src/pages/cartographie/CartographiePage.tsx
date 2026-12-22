import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import CartographieContenu, {
  type CartographieScope,
} from '../../components/cartographie/CartographieContenu';
import { useAuthStore } from '../../store/auth.store';

interface CartographiePageProps {
  /** Force le périmètre lorsque la page est montée hors de sa route naturelle. */
  scope?: CartographieScope;
  title?: string;
  subtitle?: string;
}

interface ConfigurationScope {
  basePath: string;
  tag: string;
  title: string;
  subtitle: string;
}

const CONFIGURATIONS: Record<CartographieScope, ConfigurationScope> = {
  superadmin: {
    basePath: '/admin',
    tag: '· PHAOS TRACE — Cartographie consolidée',
    title: 'Cartographie interactive de Madagascar',
    subtitle:
      'Ménages servis, ventes, distributions et mouvements géolocalisés de toutes les entreprises.',
  },
  entreprise: {
    basePath: '/company',
    tag: '· PHAOS TRACE — Cartographie Entreprise',
    title: 'Cartographie Entreprise',
    subtitle:
      'Ménages servis, ventes, distributions, SAV et suivis d’usage géolocalisés de votre organisation.',
  },
  ministere: {
    basePath: '/institution',
    tag: '· PHAOS TRACE — Cartographie Ministère',
    title: 'Cartographie Institutionnelle',
    subtitle:
      'Ménages et distributions par région, avec la précision réelle de chaque position.',
  },
};

function scopeDepuisRole(role: string | null | undefined): CartographieScope {
  const normalise = (role ?? '').toUpperCase();
  if (normalise === 'SUPERADMIN') return 'superadmin';
  if (normalise === 'MINISTERE') return 'ministere';
  return 'entreprise';
}

/**
 * Page de cartographie branchée sur `GET /api/v1/cartographie/donnees`.
 * Le périmètre (superadmin, entreprise, ministère) conditionne les filtres
 * et les données renvoyées par l'API.
 */
export default function CartographiePage({
  scope,
  title,
  subtitle,
}: CartographiePageProps) {
  const role = useAuthStore((state) => state.role);
  const scopeEffectif = scope ?? scopeDepuisRole(role);
  const configuration = CONFIGURATIONS[scopeEffectif];

  return (
    <WorkspaceLayout
      basePath={configuration.basePath}
      active="carte"
      tag={configuration.tag}
    >
      <header className="page-heading">
        <div>
          <h1>{title ?? configuration.title}</h1>
          <p className="sub">{subtitle ?? configuration.subtitle}</p>
        </div>
      </header>

      <CartographieContenu key={scopeEffectif} scope={scopeEffectif} />
    </WorkspaceLayout>
  );
}
