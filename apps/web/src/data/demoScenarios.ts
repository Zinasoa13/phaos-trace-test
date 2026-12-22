/**
 * Demo Lab : ce que chaque rôle de la plateforme peut réellement faire.
 *
 * Source : décorateurs @Roles des contrôleurs de l'API, routes protégées du web
 * (App.tsx / Sidebar.tsx) et écrans de l'application mobile (roleRoutes.ts).
 */
export type RoleDemo =
  | 'SUPERADMIN'
  | 'RESPONSABLE_ENTREPRISE'
  | 'RESPONSABLE_PRODUIT'
  | 'AGENT_TERRAIN'
  | 'REVENDEUR'
  | 'MINISTERE';

export type Plateforme = 'Web' | 'Mobile' | 'Web + mobile';

export interface ScenarioDemo {
  titre: string;
  resume: string;
  etapes: string[];
  /** Page web ouverte par « Lancer » (absent pour les parcours mobiles). */
  cible?: string;
}

export interface FicheRole {
  libelle: string;
  plateforme: Plateforme;
  /** Où et comment le rôle se connecte. */
  acces: string;
  resume: string;
  peutFaire: string[];
  nePeutPas: string[];
  scenarios: ScenarioDemo[];
}

export const ORDRE_ROLES: RoleDemo[] = [
  'SUPERADMIN',
  'RESPONSABLE_ENTREPRISE',
  'RESPONSABLE_PRODUIT',
  'AGENT_TERRAIN',
  'REVENDEUR',
  'MINISTERE',
];

export const FICHES_ROLES: Record<RoleDemo, FicheRole> = {
  SUPERADMIN: {
    libelle: 'Super administrateur',
    plateforme: 'Web + mobile',
    acces: 'Espace /admin sur le web. Sur mobile, il a les mêmes canaux qu’un agent terrain PHAOS.',
    resume: 'Administre toute la plateforme : comptes, entreprises, produits, QR codes, projets, abonnements et rapports.',
    peutFaire: [
      'Créer les utilisateurs (agents terrain, ministères), les entreprises avec leur responsable, et modifier ou supprimer des comptes',
      'Créer et modifier les organisations, les projets et leurs objectifs par région, les entrepôts',
      'Importer les produits (Excel), les ménages et les clients institutionnels ; synchroniser avec Dolibarr ; purger des imports',
      'Générer, régénérer et bloquer les QR codes (en masse), exporter les QR en PDF',
      'Gérer les abonnements : plans, création, renouvellement, changement de statut, réactivation à 100 %',
      'Superviser ventes, distributions, garanties, suivi d’usage SAV, acheteurs, revendeurs et ménages',
      'Traiter les alertes et anomalies, consulter le journal d’audit et la vérification des mouvements',
      'Produire les rapports par entreprise ou par ministère, avec export, et le rapport des objectifs de distribution',
      'Sur mobile : vendre, distribuer, enregistrer un suivi d’usage, un retour ou un rebut',
    ],
    nePeutPas: ['Activer un QR code à la réception (réservé au responsable produit)'],
    scenarios: [
      {
        titre: 'Importer des produits et générer les QR codes',
        resume: 'Du fichier Excel aux produits enregistrés et synchronisés avec Dolibarr.',
        etapes: [
          'Produits : déposer le fichier (.xlsx, .xls ou .csv) puis « Charger les produits »',
          'Cibler un ou plusieurs lots et lancer la génération des QR codes en masse',
          'Contrôler les QR générés dans le tableau paginé (filtre par série ou lot)',
          'Valider en masse : enregistrement en base et synchronisation des fiches Dolibarr',
          'Retrouver les produits dans « Produits enregistrés en base »',
        ],
        cible: '/admin/produits',
      },
      {
        titre: 'Créer une entreprise et lui rattacher ses lots',
        resume: 'Chaque entreprise ne voit ensuite que ses propres foyers, ventes et distributions.',
        etapes: [
          'Entreprises : créer l’entreprise et son responsable',
          'Choisir les lots de produits à rattacher',
          'Remettre au responsable son mot de passe temporaire',
          'Fiches techniques : filtrer par entreprise pour contrôler ses lots',
        ],
        cible: '/admin/entreprises',
      },
      {
        titre: 'Créer les comptes (agents terrain, ministère)',
        resume: 'Chaque compte reçoit un rôle qui détermine ses écrans et ses droits.',
        etapes: [
          'Utilisateurs : créer un compte, choisir son rôle et son organisation',
          'Pour un agent terrain : préciser son type (interne PHAOS ou externe)',
          'Pour un ministère : créer le compte institutionnel ou générer les mots de passe des clients institutionnels importés',
          'Modifier ou supprimer un compte existant',
        ],
        cible: '/admin/users',
      },
      {
        titre: 'Définir un projet et ses objectifs de distribution',
        resume: 'Le projet relie un ministère ou un bailleur à un quota de foyers par région.',
        etapes: [
          'Projets : créer le projet, son ministère et ses régions',
          'Fixer le quota de foyers par région',
          'Rapport « Objectifs distribution » : suivre l’avancement par rapport aux quotas',
        ],
        cible: '/admin/projets',
      },
      {
        titre: 'Retracer le parcours d’un produit',
        resume: 'De la recherche par numéro de série à la situation actuelle du foyer.',
        etapes: [
          'Produits / traçabilité : saisir un numéro de série ou scanner le QR',
          'Fiche produit : bénéficiaire actuel, responsable du dernier mouvement et sa fonction, garantie, incident éventuel',
          'Le dernier mouvement est signalé par un badge de couleur',
          'Onglets Historique, Carte, Documents et QR pour le parcours complet',
        ],
        cible: '/products/search',
      },
      {
        titre: 'Vérifier les opérations et traiter les alertes',
        resume: 'Contrôle des ventes et distributions remontées du terrain.',
        etapes: [
          'Vérification : consulter chaque mouvement avec son statut',
          'Alertes : consulter les alertes de distribution et marquer comme traitée',
          'Anomalies : changer le statut ou traiter une anomalie détectée',
        ],
        cible: '/admin/verif',
      },
      {
        titre: 'Superviser la garantie et le suivi d’usage SAV',
        resume: 'Garantie d’un mois à partir de la vente ou de la distribution.',
        etapes: [
          'Garantie : liste des garanties actives, expirées ou désactivées',
          'Un produit retourné ou rebuté voit sa garantie désactivée, réactivée par une nouvelle vente ou distribution',
          'Suivi d’usage SAV : choisir un dossier et lire le constat, la satisfaction et la garantie',
        ],
        cible: '/admin/garantie',
      },
      {
        titre: 'Gérer les abonnements et réactiver un client',
        resume: 'Un abonnement à 0 % bloque l’accès du client jusqu’à sa réactivation.',
        etapes: [
          'Abonnements : indicateurs, répartition par statut, filtres et recherche',
          'Activation : les clients à 0 % apparaissent dans le tableau',
          '« ACTIVER » remet l’abonnement à 100 % et lève le blocage',
        ],
        cible: '/admin/activation',
      },
      {
        titre: 'Produire un rapport par entreprise ou ministère',
        resume: 'Rapports séparés pour chaque entreprise et chaque ministère.',
        etapes: [
          'Rapports & Résultats : choisir le modèle Entreprise (ventes) ou Ministère (distributions)',
          'Filtrer par entreprise ou ministère, par région (clic sur une barre) et par période',
          'Lire les indicateurs, les courbes et le tableau par région',
          'Exporter en PDF, CSV ou Excel',
        ],
        cible: '/admin/rapports',
      },
    ],
  },

  RESPONSABLE_ENTREPRISE: {
    libelle: 'Responsable d’entreprise',
    plateforme: 'Web + mobile',
    acces: 'Espace /company sur le web ; sur mobile, une fiche produit en lecture seule.',
    resume: 'Consulte et analyse l’activité de sa propre entreprise. Il ne voit que les données de ses lots.',
    peutFaire: [
      'Consulter le tableau de bord : produits, stock, ventes, distributions et chiffre d’affaires du mois',
      'Voir ses produits et son stock par entrepôt, et l’état de ses QR codes',
      'Consulter les fiches techniques de ses foyers',
      'Retracer un foyer par son numéro de série (situation, historique, carte)',
      'Voir ses acheteurs, les ménages concernés et la cartographie de ses mouvements',
      'Produire son rapport (ventes, distributions, recettes) et l’exporter',
      'Consulter son abonnement et son profil',
      'Sur mobile : rechercher une fiche produit par numéro de série ou QR (lecture seule)',
    ],
    nePeutPas: [
      'Créer ou modifier un produit, un utilisateur, un lot ou un QR code',
      'Enregistrer une vente, une distribution, un retour ou un rebut',
      'Voir les données des autres entreprises',
      'Filtrer par entreprise ou par ministère (il est limité à la sienne)',
    ],
    scenarios: [
      {
        titre: 'Lire le tableau de bord',
        resume: 'Vue d’ensemble de son activité.',
        etapes: [
          'Tableau de bord : produits, stock disponible, ventes et distributions récentes',
          'Chiffre d’affaires du mois (ventes au statut « payé »)',
          'Carte des points de vente',
        ],
        cible: '/company',
      },
      {
        titre: 'Suivre ses produits et son stock',
        resume: 'Les foyers rattachés à son entreprise.',
        etapes: [
          'Produits & Stock Entrepôt : lots, stock par entrepôt et par statut',
          'QR Codes : consulter les codes QR de ses produits et exporter en PDF',
        ],
        cible: '/company/stock',
      },
      {
        titre: 'Consulter les fiches techniques de ses foyers',
        resume: 'Une fiche par lot, avec ses caractéristiques.',
        etapes: [
          'Fiches techniques : rechercher un modèle, un lot ou un combustible',
          '« Voir le détail » : performances, construction, conformité et stock',
        ],
        cible: '/company/fiches-techniques',
      },
      {
        titre: 'Retracer un foyer',
        resume: 'Retrouver un foyer par son numéro de série.',
        etapes: [
          'Traçabilité Produit : saisir le numéro de série',
          'Fiche produit : bénéficiaire actuel, dernier mouvement, responsable et fonction, garantie, incident',
          'Onglets Historique et Carte',
        ],
        cible: '/company/traceabilite',
      },
      {
        titre: 'Suivre ses acheteurs et ses ménages',
        resume: 'Les clients touchés par les ventes et distributions de ses foyers.',
        etapes: [
          'Acheteurs : ventes finales et ventes via revendeurs',
          'Ménages : ménages importés et leur statut',
        ],
        cible: '/company/acheteurs',
      },
      {
        titre: 'Analyser sa cartographie',
        resume: 'Ventes et distributions sur le territoire.',
        etapes: [
          'Cartographie : filtrer par région, type de mouvement, statut de distribution ou période',
          'Cliquer un point pour voir l’opération concernée',
        ],
        cible: '/company/carte',
      },
      {
        titre: 'Produire son rapport de résultats',
        resume: 'Le même rapport que celui du superadmin, limité à son entreprise.',
        etapes: [
          'Rapports Entreprise : ventes, distributions, chiffre d’affaires encaissé et recettes déclarées (subventionné)',
          'Courbes des ventes par canal et des distributions',
          'Cliquer une région du graphique pour filtrer, ou choisir une période',
          'Exporter en PDF, CSV ou Excel',
        ],
        cible: '/company/rapports',
      },
      {
        titre: 'Surveiller son abonnement',
        resume: 'L’accès à l’espace dépend de la validité de l’abonnement.',
        etapes: [
          'Abonnement : cycle, pourcentage restant et échéance',
          'À 0 %, l’accès est bloqué jusqu’à la réactivation par PHAOS',
        ],
        cible: '/company/abonnement',
      },
      {
        titre: 'Consulter une fiche produit sur mobile',
        resume: 'Écran « Consultation Fiche Produit Dolibarr », en lecture seule.',
        etapes: [
          'Se connecter à l’application mobile',
          'Saisir le numéro de série ou le code QR puis « Rechercher »',
          'Lire la référence Dolibarr, le statut du stock, le statut du QR code, le prix et la description',
        ],
      },
    ],
  },

  RESPONSABLE_PRODUIT: {
    libelle: 'Responsable produit (stock)',
    plateforme: 'Web + mobile',
    acces: 'Arrive sur « Activation QR code » ; accès web au stock et aux distributions.',
    resume: 'Interne PHAOS : réceptionne les foyers, active leur QR code et suit le stock.',
    peutFaire: [
      'Activer le QR code d’un produit reçu : scan du QR, numéro de série, photo — le produit passe en stock',
      'Consulter le stock : par regroupement (modèle + type de foyer), par entrepôt et en détail par lot',
      'Consulter la liste des QR codes, les exporter en PDF et vérifier les doublons',
      'Consulter la liste des distributions (lecture seule, bouton « Actualiser »)',
    ],
    nePeutPas: [
      'Enregistrer une distribution : l’API l’autorise mais aucun écran ne lui est proposé',
      'Ouvrir les pages réservées au superadmin (Tableau de bord, Entreprises, Vérification…) : la barre latérale les affiche mais il est ramené sur « Activation QR code »',
      'Générer ou bloquer des QR codes (réservé au superadmin)',
      'Créer des utilisateurs, des projets ou des entreprises',
      'Voir les rapports, les abonnements et la cartographie',
    ],
    scenarios: [
      {
        titre: 'Activer un QR code à la réception',
        resume: 'Seul ce rôle active les QR : le produit devient disponible en stock.',
        etapes: [
          'Activation QR code : scanner le QR collé sur le produit (ou saisir le code)',
          'Vérifier le numéro de série',
          'Ajouter la photo de preuve',
          'Valider : le QR est actif et le produit est en stock',
        ],
        cible: '/admin/qrcodes/activation',
      },
      {
        titre: 'Suivre le stock',
        resume: 'Mouvements d’entrée et état des lots.',
        etapes: [
          'Stock : consulter le stock par regroupement (modèle + type de foyer) et par entrepôt',
          'Détail du stock par lot : numéro de lot, modèle, entrepôt, entreprise, unités',
        ],
        cible: '/admin/stock',
      },
      {
        titre: 'Consulter les distributions',
        resume: 'Les remises de foyers aux ménages bénéficiaires.',
        etapes: [
          'Distributions : liste des distributions enregistrées, avec « Actualiser »',
          'La saisie d’une distribution se fait sur le mobile par l’agent terrain',
        ],
        cible: '/admin/distributions',
      },
    ],
  },

  AGENT_TERRAIN: {
    libelle: 'Agent terrain',
    plateforme: 'Mobile',
    acces: 'Application mobile. À la connexion, il choisit un canal d’opération.',
    resume: 'Enregistre sur le terrain les ventes et distributions, avec preuves et position GPS.',
    peutFaire: [
      'Vendre à un revendeur : le compte et le code PIN du revendeur sont générés automatiquement',
      'Vendre à un ménage (statut « Non validée ») et finaliser la vente',
      'Distribuer un foyer : scan du QR, projet, ménage importé, prix et paiement si subventionné',
      'Joindre des preuves (photos, facture) et la position GPS à chaque opération',
      'Agent interne PHAOS uniquement : suivi d’usage SAV, avec décision de retour ou de rebut',
    ],
    nePeutPas: [
      'Accéder à l’espace web (superadmin, entreprise ou institution)',
      'Voir les rapports, la cartographie ou les abonnements',
      'Pour un agent externe : enregistrer un suivi d’usage, un retour ou un rebut',
    ],
    scenarios: [
      {
        titre: 'Vendre à un revendeur',
        resume: 'Canal « Vente à revendeur ».',
        etapes: [
          'Renseigner le revendeur : nom, téléphone, adresse et région (ou choisir un revendeur existant)',
          'Produits & paiement : numéro(s) de série, prix unitaire et moyen de paiement',
          'Prendre une photo, vérifier la position GPS',
          'Valider : le code PIN du revendeur est généré et affiché',
        ],
      },
      {
        titre: 'Vendre à un ménage',
        resume: 'Canal « Vente à un client final (ménage) ».',
        etapes: [
          'Sélectionner un ménage au statut « Non validée » et sa région',
          'Produits & prix : numéro(s) de série et prix unitaire',
          'Ajouter la facture de paiement (facultative) et une photo',
          'Valider la vente',
        ],
      },
      {
        titre: 'Distribuer un foyer à un ménage',
        resume: 'Canal « Distribution ».',
        etapes: [
          'Choisir le canal : gratuit ou subventionné (prix convenu et paiement acquitté)',
          'Sélectionner le projet (ministère ou bailleur)',
          'Scanner le QR du foyer : il est ajouté à la sélection',
          'Choisir le ménage bénéficiaire importé',
          'Ajouter les preuves photographiques et valider',
        ],
      },
      {
        titre: 'Enregistrer un suivi d’usage SAV (agent PHAOS)',
        resume: 'Réservé aux agents internes PHAOS.',
        etapes: [
          'Saisir le numéro de série du foyer',
          'Évaluer la sensibilisation puis le constat sur le terrain (utilisation ou incident)',
          'Choisir la décision : retour ou rebut, avec l’entrepôt de réintégration pour un retour',
          'GPS certifié automatique, puis valider le suivi',
        ],
      },
    ],
  },

  REVENDEUR: {
    libelle: 'Revendeur',
    plateforme: 'Mobile',
    acces: 'Application mobile, connexion par code PIN remis lors de sa vente. Accès direct au formulaire de vente.',
    resume: 'Revend les foyers achetés auprès de PHAOS à des clients finaux.',
    peutFaire: [
      'Enregistrer une vente à un client final : numéro de série, acheteur, téléphone, village, région',
      'Renseigner la taille du ménage, le prix unitaire et le moyen de paiement',
      'Enregistrer sa position GPS pour la vente',
    ],
    nePeutPas: [
      'Accéder à l’espace web',
      'Distribuer, retourner ou rebuter un foyer, ni faire de suivi d’usage',
      'Consulter les rapports, le stock ou les autres revendeurs',
    ],
    scenarios: [
      {
        titre: 'Enregistrer une vente à un client final',
        resume: 'Un seul écran : « Enregistrer une vente ».',
        etapes: [
          'Se connecter avec le code PIN',
          'Saisir le numéro de série du foyer',
          'Renseigner l’acheteur : nom, téléphone, village / fokontany, région, taille du ménage',
          'Indiquer le prix unitaire et le moyen de paiement',
          'Utiliser ma position (GPS) puis « Enregistrer la vente »',
        ],
      },
    ],
  },

  MINISTERE: {
    libelle: 'Ministère / régulateur',
    plateforme: 'Web',
    acces: 'Espace /institution sur le web.',
    resume: 'Suit en lecture seule les distributions et l’usage des foyers de ses projets.',
    peutFaire: [
      'Consulter le tableau de bord institutionnel et la cartographie institutionnelle',
      'Suivre l’usage des foyers : constats, satisfaction, garantie, retours et rebuts',
      'Produire le rapport des distributions (quota, taux d’atteinte, recettes) et l’exporter',
      'Consulter la liste et l’export des clients institutionnels, et les mouvements à vérifier',
      'Consulter son abonnement et son profil',
    ],
    nePeutPas: [
      'Créer ou modifier quoi que ce soit : le rôle est en lecture seule',
      'Voir les ventes, le stock ou les données des entreprises',
      'Filtrer par entreprise ou par autre ministère',
    ],
    scenarios: [
      {
        titre: 'Lire le tableau de bord institutionnel',
        resume: 'Vue d’ensemble des projets du ministère.',
        etapes: ['Tableau de bord : distributions, ménages validés et avancement par rapport aux quotas'],
        cible: '/institution',
      },
      {
        titre: 'Analyser la cartographie des distributions',
        resume: 'Où les foyers de ses projets ont été distribués.',
        etapes: [
          'Cartographie : visualiser les distributions et les ménages validés',
          'Filtrer par région, type de mouvement, statut de distribution ou période',
          'Repérer les zones non couvertes',
        ],
        cible: '/institution/carte',
      },
      {
        titre: 'Suivre l’usage des foyers par les ménages',
        resume: 'Les suivis remontés par les agents terrain.',
        etapes: [
          'Suivi d’usage : choisir une fiche (ménage, projet, agent)',
          'Lire le constat (incident ou utilisation) et la satisfaction',
          'Voir la garantie : active, expirée ou désactivée (retour ou rebut)',
        ],
        cible: '/institution/suivi-usage',
      },
      {
        titre: 'Produire le rapport des distributions',
        resume: 'Rapport consolidé de ses projets.',
        etapes: [
          'Rapports Ministère : distributions effectuées, quota, taux d’atteinte et écart au quota',
          'Recettes déclarées des distributions subventionnées',
          'Filtrer par projet, région ou période',
          'Exporter en PDF, CSV ou Excel',
        ],
        cible: '/institution/rapports',
      },
      {
        titre: 'Surveiller son abonnement',
        resume: 'L’accès à l’espace dépend de la validité de l’abonnement.',
        etapes: [
          'Abonnement : cycle, pourcentage restant et échéance',
          'À 0 %, l’accès est bloqué jusqu’à la réactivation par PHAOS',
        ],
        cible: '/institution/abonnement',
      },
    ],
  },
};

export function roleDemo(role: string | null | undefined): RoleDemo | null {
  const r = (role ?? '').toUpperCase();
  return (ORDRE_ROLES as string[]).includes(r) ? (r as RoleDemo) : null;
}
