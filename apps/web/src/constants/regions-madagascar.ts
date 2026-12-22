/**
 * Référentiel des 24 régions de Madagascar et de leur chef-lieu.
 *
 * Source de vérité côté Web pour l'affichage des cases à cocher du formulaire
 * projet. L'API expose le même référentiel via `GET /api/v1/projets/regions`.
 */
export interface RegionMadagascar {
  nom: string;
  chefLieu: string;
}

export const REGIONS_MADAGASCAR: readonly RegionMadagascar[] = Object.freeze([
  { nom: 'Alaotra-Mangoro', chefLieu: 'Ambatondrazaka' },
  { nom: 'Ambatosoa', chefLieu: 'Maroantsetra' },
  { nom: "Amoron'i Mania", chefLieu: 'Ambositra' },
  { nom: 'Analamanga', chefLieu: 'Antananarivo' },
  { nom: 'Analanjirofo', chefLieu: 'Fenoarive Atsinanana (Fénérive-Est)' },
  { nom: 'Androy', chefLieu: 'Ambovombe' },
  { nom: 'Anosy', chefLieu: 'Tôlagnaro (Fort-Dauphin)' },
  { nom: 'Atsimo-Andrefana', chefLieu: 'Toliara' },
  { nom: 'Atsimo-Atsinanana', chefLieu: 'Farafangana' },
  { nom: 'Atsinanana', chefLieu: 'Toamasina' },
  { nom: 'Betsiboka', chefLieu: 'Maevatanana' },
  { nom: 'Boeny', chefLieu: 'Mahajanga' },
  { nom: 'Bongolava', chefLieu: 'Tsiroanomandidy' },
  { nom: 'Diana', chefLieu: 'Antsiranana' },
  { nom: 'Fitovinany', chefLieu: 'Manakara' },
  { nom: 'Haute Matsiatra', chefLieu: 'Fianarantsoa' },
  { nom: 'Ihorombe', chefLieu: 'Ihosy' },
  { nom: 'Itasy', chefLieu: 'Miarinarivo' },
  { nom: 'Melaky', chefLieu: 'Maintirano' },
  { nom: 'Menabe', chefLieu: 'Morondava' },
  { nom: 'Sava', chefLieu: 'Sambava' },
  { nom: 'Sofia', chefLieu: 'Antsohihy' },
  { nom: 'Vakinankaratra', chefLieu: 'Antsirabe' },
  { nom: 'Vatovavy', chefLieu: 'Mananjary' },
]);
