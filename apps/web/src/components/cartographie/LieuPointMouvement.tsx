import LieuGps from '../geo/LieuGps';
import type { MouvementCartographie } from '../../types/cartographie.types';

/**
 * Nom du lieu où le mouvement a été enregistré. Le géocodage n'est fait que
 * pour une vraie position GPS mobile : une position « régionale » n'est que le
 * centre approximatif de la région et donnerait un nom de lieu trompeur.
 */
export default function LieuPointMouvement({
  mouvement,
}: {
  mouvement: MouvementCartographie;
}) {
  if (mouvement.precision_position !== 'GPS_MOBILE') {
    return (
      <span className="cell-secondary">
        Non identifiable (pas de position GPS mobile)
      </span>
    );
  }
  return (
    <LieuGps latitude={mouvement.latitude} longitude={mouvement.longitude} />
  );
}
