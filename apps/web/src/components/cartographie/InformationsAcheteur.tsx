import type { AcheteurCartographie, MouvementCartographie } from '../../types/cartographie.types';

interface InformationsAcheteurProps {
  mouvement: MouvementCartographie;
}

function valeur(value: string | null | undefined): string {
  return value?.trim() || '—';
}

function coordonnee(value: number | null | undefined): string {
  return value == null ? '—' : value.toFixed(6);
}

function lignesAcheteur(
  acheteur: AcheteurCartographie | null | undefined,
  estRevendeur: boolean,
): Array<[string, string]> {
  if (estRevendeur) {
    return [
      ['Nom complet', valeur(acheteur?.nom_complet)],
      ['Téléphone', valeur(acheteur?.telephone)],
      ['Contact', valeur(acheteur?.contact)],
      ['Adresse', valeur(acheteur?.adresse)],
      ['CIN / identifiant', valeur(acheteur?.cin || acheteur?.identifiant)],
      ['Région', valeur(acheteur?.region)],
      [
        'Coordonnées GPS',
        `${coordonnee(acheteur?.latitude)}, ${coordonnee(acheteur?.longitude)}`,
      ],
    ];
  }

  return [
    ['Nom et prénoms', valeur(acheteur?.nom_complet)],
    ['Téléphone', valeur(acheteur?.telephone)],
    ['Adresse / localité', valeur(acheteur?.adresse)],
    ['Région', valeur(acheteur?.region)],
    [
      'Coordonnées GPS',
      `${coordonnee(acheteur?.latitude)}, ${coordonnee(acheteur?.longitude)}`,
    ],
  ];
}

function lignesRevendeur(
  revendeur: AcheteurCartographie | null | undefined,
): Array<[string, string]> {
  return [
    ['Nom', valeur(revendeur?.nom_complet)],
    ['Téléphone / contact', valeur(revendeur?.telephone || revendeur?.contact)],
    ['Adresse', valeur(revendeur?.adresse)],
    ['Identifiant', valeur(revendeur?.identifiant)],
  ];
}

function listeInformations(lignes: Array<[string, string]>) {
  return (
    <dl
      style={{
        display: 'grid',
        gridTemplateColumns: 'max-content minmax(0, 1fr)',
        gap: '3px 8px',
        margin: '6px 0 0',
        fontSize: 12,
      }}
    >
      {lignes.map(([libelle, contenu]) => (
        <div key={libelle} style={{ display: 'contents' }}>
          <dt style={{ fontWeight: 700 }}>{libelle} :</dt>
          <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{contenu}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function InformationsAcheteur({
  mouvement,
}: InformationsAcheteurProps) {
  const estVenteRevendeur =
    mouvement.type_mouvement === 'VENTE_A_REVENDEUR';
  const estVenteFinaleRevendeur =
    mouvement.type_mouvement === 'VENTE_FINALE_PAR_REVENDEUR';

  if (!estVenteRevendeur && !estVenteFinaleRevendeur) return null;

  return (
    <section
      aria-label="Informations complètes de l'acheteur"
      style={{
        borderTop: '1px solid var(--line)',
        marginTop: 8,
        paddingTop: 8,
      }}
    >
      <strong>Informations complètes de l’acheteur</strong>
      <div style={{ fontSize: 12, marginTop: 5 }}>
        {estVenteRevendeur
          ? 'Revendeur acheteur'
          : 'Client acheteur du revendeur'}
      </div>
      {listeInformations(
        lignesAcheteur(mouvement.acheteur, estVenteRevendeur),
      )}
      {estVenteFinaleRevendeur && (
        <>
          <div style={{ fontSize: 12, fontWeight: 700, marginTop: 8 }}>
            Revendeur vendeur
          </div>
          {listeInformations(lignesRevendeur(mouvement.revendeur_vendeur))}
        </>
      )}
    </section>
  );
}
