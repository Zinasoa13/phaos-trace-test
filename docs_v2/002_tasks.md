Titre : Tâche 1.3 - Intégration des ménages dans l'import Excel (Nom, Entreprise, Téléphone, Village, Région, Ménage, Achat)

description

Cette tâche fait évoluer l'import Excel existant afin de lier les données importées aux ménages selon la même logique que l'import des produits. Chaque ligne du fichier Excel est analysée et rattachée à un ménage à partir des colonnes Nom, Entreprise, Téléphone, Village, Région, Ménage et Achat (validée / non -validée), en garantissant la cohérence des données, le rattachement au ménage et l'état de validation de l'achat.

taches technique
Fichiers concernés :

apps/api/src/modules/beneficiaires/entities/beneficiaire.entity.ts (ou menage.entity.ts) — entité ménage/bénéficiaire avec nom, entreprise, telephone, village, region, menage (code/référence ou libellé du foyer) et achat_validee (booléen / statut validee | non_validee)

apps/api/src/modules/imports/dto/import-excel-menage.dto.ts — validation et normalisation des colonnes Nom, Entreprise, Téléphone, Village, Région, Ménage et Achat (validée / non -validée)

apps/api/src/modules/imports/imports.service.ts et apps/api/src/modules/imports/imports.controller.ts — extension du traitement Excel existant pour résoudre/lier le ménage, normaliser le statut d'achat (validée / non -validée / non validée) et persister dans DataSource.transaction comme pour les produits

apps/web/src/services/imports.api.ts et apps/web/src/pages/ImportsPage.tsx — adaptation de l'import Excel côté interface avec prévisualisation/bilan des colonnes (Nom, Entreprise, Téléphone, Village, Région, Ménage, Achat) et du rattachement aux ménages

Étape 1 : Mapper et normaliser les 7 colonnes Excel (Nom, Entreprise, Téléphone, Village, Région, Ménage, Achat (validée / non -validée)) et convertir la colonne d'achat en état booléen/énuméré (validée vs non-validée)

Étape 2 : Rechercher ou créer/lier le ménage cible (Ménage + localisation Village / Région / Entreprise) suivant le même modèle de résolution et de dédoublonnage que l'import des produits

Étape 3 : Exécuter l'enregistrement et le rattachement au ménage au sein d'une transaction TypeORM (DataSource.transaction) en collectant les erreurs par ligne sans bloquer le reste du fichier

Étape 4 : Restituer le compte rendu d'importation (lignes traitées, liées au ménage, achats validés/non validés et anomalies éventuelles) dans l'API et le portail Web

critère d'acceptation
Un fichier Excel contenant les colonnes Nom, Entreprise, Téléphone, Village, Région, Ménage et Achat (validée / non -validée) est traité et lié au ménage correspondant comme l'import des produits

Les valeurs validée et non -validée (ainsi que leurs variantes de casse/espaces) sont correctement reconnues et enregistrées

Les lignes invalides ou incomplètes sont remontées avec leur numéro de ligne sans interrompre les lignes valides, et toute erreur critique déclenche un rollback transactionnel

Aucun doublon incohérent de ménage n'est créé lors d'un ré-import du même fichier ou d'une mise à jour