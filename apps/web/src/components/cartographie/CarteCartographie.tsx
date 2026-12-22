import { useMemo } from 'react';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import { iconePin } from './iconePin';
import type {
  DonneesCartographie,
  MenageCartographie,
  MouvementCartographie,
  PrecisionPosition,
  RegionCartographie,
} from '../../types/cartographie.types';
import InformationsAcheteur from './InformationsAcheteur';
import LieuPointMouvement from './LieuPointMouvement';

export const COULEURS_MOUVEMENT: Record<string, string> = {
  VENTE_FINALE: '#2563eb',
  VENTE_A_REVENDEUR: '#ea580c',
  VENTE_FINALE_PAR_REVENDEUR: '#db2777',
  DISTRIBUTION: '#16a34a',
  DISTRIBUTION_SUBVENTIONNEE: '#0d9488',
  SAV: '#7c3aed',
};

export function couleurMouvement(type: string): string {
  if (type.startsWith('SAV')) return COULEURS_MOUVEMENT.SAV;
  return COULEURS_MOUVEMENT[type] ?? '#64748b';
}

/**
 * Type utilisé pour l'affichage (libellé, couleur) : une distribution au canal
 * « subventionne » est distinguée d'une distribution gratuite.
 */
export function typeAffiche(mouvement: {
  type_mouvement: string;
  canal_distribution?: string | null;
}): string {
  if (
    mouvement.type_mouvement === 'DISTRIBUTION' &&
    mouvement.canal_distribution?.toLowerCase() === 'subventionne'
  ) {
    return 'DISTRIBUTION_SUBVENTIONNEE';
  }
  return mouvement.type_mouvement;
}

export function libelleTypeMouvement(type: string): string {
  switch (type) {
    case 'VENTE':
    case 'VENTE_FINALE':
      return 'Vente finale';
    case 'REVENDEUR':
    case 'VENTE_A_REVENDEUR':
      return 'Vente à revendeur';
    case 'VENTE_FINALE_PAR_REVENDEUR':
      return 'Vente finale par revendeur';
    case 'DISTRIBUTION':
      return 'Distribution';
    case 'DISTRIBUTION_SUBVENTIONNEE':
      return 'Distribution subventionnée';
    case 'SAV':
      return 'SAV (retour, rebut, suivi usage)';
    case 'SAV_RETOUR':
      return 'SAV — Retour';
    case 'SAV_REBUT':
      return 'SAV — Rebut';
    case 'SAV_SUIVI':
      return 'SAV — Suivi usage';
    default:
      return type;
  }
}

/** Libellé du lieu du mouvement : point de vente, de distribution, etc. */
export function libellePointMouvement(type: string): string {
  if (type.startsWith('VENTE') || type === 'REVENDEUR') return 'Point de vente';
  if (type.startsWith('DISTRIBUTION')) return 'Point de distribution';
  if (type === 'SAV_SUIVI') return 'Point de suivi';
  if (type === 'SAV_RETOUR') return 'Point de retour';
  if (type === 'SAV_REBUT') return 'Point de rebut';
  return 'Lieu du mouvement';
}

/** Vente dont le client est un acheteur (revendeur ou client du revendeur), pas un ménage enregistré. */
export function estVenteAcheteur(type: string): boolean {
  return type === 'VENTE_A_REVENDEUR' || type === 'VENTE_FINALE_PAR_REVENDEUR';
}

export function libellePrecision(precision: PrecisionPosition): string {
  if (precision === 'GPS_MOBILE') return 'GPS mobile';
  if (precision === 'REGION') return 'Position régionale';
  return 'Position inconnue';
}

export function cleRegion(region?: string | null): string {
  return (region ?? '').trim() || 'Non renseignée';
}

export function formaterDateMouvement(date: string | null | undefined): string {
  if (!date) return '—';
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

function estPositionnable(
  point: { latitude: number | null; longitude: number | null },
): point is { latitude: number; longitude: number } {
  return (
    typeof point.latitude === 'number' &&
    Number.isFinite(point.latitude) &&
    typeof point.longitude === 'number' &&
    Number.isFinite(point.longitude)
  );
}

interface CentreRegion {
  region: string;
  latitude: number;
  longitude: number;
  agregat: RegionCartographie;
  couleur: string;
}

function calculerCentresRegions(
  donnees: DonneesCartographie,
): CentreRegion[] {
  const cumuls = new Map<
    string,
    { latitude: number; longitude: number; count: number }
  >();

  const ajouter = (region: string | null | undefined, point: MenageCartographie | MouvementCartographie) => {
    if (!estPositionnable(point)) return;
    const cle = cleRegion(region ?? point.region);
    const cumul = cumuls.get(cle) ?? { latitude: 0, longitude: 0, count: 0 };
    cumul.latitude += point.latitude;
    cumul.longitude += point.longitude;
    cumul.count += 1;
    cumuls.set(cle, cumul);
  };

  for (const menage of donnees.menages) ajouter(menage.region, menage);
  for (const mouvement of donnees.mouvements) ajouter(mouvement.region, mouvement);

  const centres: CentreRegion[] = [];
  for (const agregat of donnees.regions) {
    const cumul = cumuls.get(agregat.region);
    if (!cumul || cumul.count === 0) continue;
    centres.push({
      region: agregat.region,
      latitude: cumul.latitude / cumul.count,
      longitude: cumul.longitude / cumul.count,
      agregat,
      couleur:
        agregat.taux_couverture >= 60
          ? '#15803d'
          : agregat.taux_couverture >= 25
            ? '#ca8a04'
            : '#174c70',
    });
  }
  return centres;
}

function PinLegende({ couleur }: { couleur: string }) {
  return (
    <svg
      viewBox="0 0 24 32"
      width={11}
      height={14}
      style={{ verticalAlign: '-2px' }}
      aria-hidden="true"
    >
      <path
        d="M12 0C5.9 0 1 4.9 1 11c0 8.2 11 20 11 20s11-11.8 11-20C23 4.9 18.1 0 12 0z"
        fill={couleur}
      />
      <circle cx="12" cy="11" r="4" fill="white" />
    </svg>
  );
}

interface CarteCartographieProps {
  donnees: DonneesCartographie;
  modeMinistere?: boolean;
  regionSelectionnee: string;
  onSelectRegion: (region: string) => void;
  onSelectMouvement: (mouvement: MouvementCartographie) => void;
}

export default function CarteCartographie({
  donnees,
  modeMinistere = false,
  regionSelectionnee,
  onSelectRegion,
  onSelectMouvement,
}: CarteCartographieProps) {
  const centresRegions = useMemo(
    () => calculerCentresRegions(donnees),
    [donnees],
  );

  const mouvementsPositionnes = useMemo(
    () =>
      donnees.mouvements.filter(
        (mouvement) =>
          (!modeMinistere ||
            mouvement.type_mouvement === 'DISTRIBUTION' ||
            mouvement.type_mouvement === 'SAV_SUIVI') &&
          estPositionnable(mouvement),
      ),
    [donnees.mouvements, modeMinistere],
  );

  const selectionNorm = regionSelectionnee.trim().toLowerCase();

  return (
    <div className="card" style={{ padding: 12 }}>
      <MapContainer
        center={[-19.5, 46.8]}
        zoom={6}
        style={{ height: 480, borderRadius: 10 }}
        scrollWheelZoom
      >
        <TileLayer
          attribution="© OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {centresRegions.map((centre) => {
          const actif =
            selectionNorm.length > 0 &&
            centre.region.trim().toLowerCase() === selectionNorm;
          const rayon = Math.min(
            34,
            10 + Math.sqrt(centre.agregat.menages_total + centre.agregat.mouvements_total) * 1.6,
          );
          return (
            <Marker
              key={`region-${centre.region}`}
              position={[centre.latitude, centre.longitude]}
              icon={iconePin(actif ? '#f97316' : centre.couleur, {
                taille: Math.round(rayon + 24),
                actif,
              })}
              eventHandlers={{ click: () => onSelectRegion(centre.region) }}
            >
              <Popup>
                <strong>{centre.region}</strong>
                <br />
                {centre.agregat.menages_total.toLocaleString('fr-FR')} ménage(s)
                enregistré(s)
                <br />
                {modeMinistere ? 'Distributions' : 'Mouvements'} :{' '}
                {(modeMinistere
                  ? centre.agregat.distributions
                  : centre.agregat.mouvements_total
                ).toLocaleString('fr-FR')}
                {modeMinistere && (
                  <>
                    <br />
                    Suivis d'usage : {centre.agregat.sav.toLocaleString('fr-FR')}
                  </>
                )}
                {!modeMinistere && (
                  <>
                    <br />
                    Ventes : {centre.agregat.ventes.toLocaleString('fr-FR')} ·
                    Distributions :{' '}
                    {centre.agregat.distributions.toLocaleString('fr-FR')} ·
                    SAV : {centre.agregat.sav.toLocaleString('fr-FR')}
                  </>
                )}
              </Popup>
            </Marker>
          );
        })}

        {mouvementsPositionnes.map((mouvement) => (
          <Marker
            key={`mouvement-${mouvement.id}`}
            position={[mouvement.latitude as number, mouvement.longitude as number]}
            icon={iconePin(couleurMouvement(typeAffiche(mouvement)), { taille: 30 })}
            eventHandlers={{
              click: () => {
                if (mouvement.region) onSelectRegion(mouvement.region);
                onSelectMouvement(mouvement);
              },
            }}
          >
            <Popup>
              <strong>{libelleTypeMouvement(typeAffiche(mouvement))}</strong>
              <br />
              {mouvement.numero_serie
                ? `N° série produit : ${mouvement.numero_serie}`
                : 'Produit non renseigné'}
              <br />
              {estVenteAcheteur(mouvement.type_mouvement)
                ? `Acheteur : ${mouvement.menage ?? '—'}`
                : mouvement.menage
                  ? `Ménage : ${mouvement.menage}`
                  : mouvement.menage_id
                    ? `Ménage : ${mouvement.menage_id}`
                    : 'Ménage non renseigné'}
              {mouvement.menage_numero_serie &&
                !estVenteAcheteur(mouvement.type_mouvement) && (
                <>
                  <br />
                  N° série ménage : {mouvement.menage_numero_serie}
                </>
              )}
              <br />
              Région : {cleRegion(mouvement.region)}
              <br />
              {libellePointMouvement(mouvement.type_mouvement)} :{' '}
              <LieuPointMouvement mouvement={mouvement} />
              <br />
              Date : {formaterDateMouvement(mouvement.date_mouvement)}
              <br />
              {mouvement.agent
                ? `Agent : ${mouvement.agent}`
                : mouvement.revendeur
                  ? `Revendeur : ${mouvement.revendeur}`
                  : 'Agent non renseigné'}
              <br />
              Précision : {libellePrecision(mouvement.precision_position)}
              <InformationsAcheteur mouvement={mouvement} />
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      <div
        className="row"
        style={{ flexWrap: 'wrap', gap: 14, marginTop: 10, fontSize: 12 }}
      >
        <span>
          <PinLegende couleur="#174c70" /> Agrégat régional
          (taille = volume)
        </span>
        {Object.entries(COULEURS_MOUVEMENT)
          .filter(([type]) =>
            modeMinistere
              ? type.startsWith('DISTRIBUTION') || type === 'SAV_SUIVI'
              : true,
          )
          .map(([type, couleur]) => (
            <span key={type}>
              <PinLegende couleur={couleur} />{' '}
              {libelleTypeMouvement(type)}
            </span>
          ))}
      </div>
    </div>
  );
}
