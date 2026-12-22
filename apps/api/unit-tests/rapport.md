# Rapport des tests unitaires PHAOS TRACE

- Exécution : 2026-12-09T12:46:43.394Z
- État global : **ÉCHEC**
- Modules exécutés : 16
- Tests : 33 — 30 OK, 3 KO, 0 ignoré(s)

## Résultats détaillés

### abonnements
- test 1 : OK calcule une expiration et la validité restante
- test 2 : OK refuse un abonnement expiré ou suspendu

### alertes
- test 1 : OK clôture une alerte en conservant les données d’arbitrage

### audit
- test 1 : OK enregistre un événement d’audit avec son contexte

### beneficiaires
- test 1 : OK relie le ménage à son projet et à sa distribution
- test 2 : OK expose des statuts explicites de validation d’achat

### distributions
- test 1 : OK exige une preuve valide avant toute écriture
- test 2 : OK retourne les mouvements avec produit et preuves associés
- test 3 : KO enregistre le mouvement, la preuve GPS et le rattachement au ménage
  Erreur :
  TypeError: Cannot read properties of undefined (reading 'createQueryBuilder')
      at E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\src\modules\distributions\distributions.service.ts:416:21
      at DistributionsService.creer (E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\src\modules\distributions\distributions.service.ts:284:39)
      at E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\unit-tests\distributions.spec.ts:287:22
      at Object.<anonymous> (E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\unit-tests\test-case.ts:13:7)
- test 4 : OK ne propose que les produits conformes en stock avec un QR actif
- test 5 : OK charge les ménages et leurs informations d’affichage
- test 6 : OK refuse un produit dont la conformité n’est pas validée
- test 7 : OK refuse un produit qui n’est plus en stock
- test 8 : OK refuse un produit dont le QR code n’est pas actif
- test 9 : OK refuse un produit déjà distribué
- test 10 : KO un QR scanné identifie et sélectionne le même produit éligible
  Erreur :
  TypeError: manager.getRepository(...).createQueryBuilder is not a function
      at E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\src\modules\distributions\distributions.service.ts:518:12
      at DistributionsService.creer (E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\src\modules\distributions\distributions.service.ts:284:39)
      at E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\unit-tests\distributions.spec.ts:452:22
      at Object.<anonymous> (E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\unit-tests\test-case.ts:13:7)
- test 11 : OK exige latitude et longitude GPS valides pour enregistrer le mouvement
- test 12 : KO enregistre une distribution par produit tout en gardant le même ménage lié
  Erreur :
  TypeError: manager.getRepository(...).createQueryBuilder is not a function
      at E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\src\modules\distributions\distributions.service.ts:518:12
      at DistributionsService.creer (E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\src\modules\distributions\distributions.service.ts:284:39)
      at E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\unit-tests\distributions.spec.ts:565:5
      at Object.<anonymous> (E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\unit-tests\test-case.ts:13:7)

### dolibarr
- test 1 : OK retrouve une fiche produit à partir du numéro de série scanné

### entrepots
- test 1 : OK ajuste le stock en préservant le plancher zéro

### identity
- test 1 : OK émet un jeton d’accès lié au rôle et à la session

### imports
- test 1 : OK analyse les colonnes françaises et valide une ligne conforme
- test 2 : OK signale les colonnes obligatoires absentes sans persister

### mail
- test 1 : OK échappe les données du courriel dans le modèle de réinitialisation
- test 2 : OK refuse les liens de réinitialisation non HTTP

### organizations
- test 1 : OK liste les organisations en les triant par date

### products
- test 1 : OK autorise un agent de l’entreprise propriétaire du produit
- test 2 : OK bloque l’accès d’une autre entreprise et autorise le superadmin

### projets
- test 1 : OK fournit le référentiel complet des 24 régions

### qr
- test 1 : OK génère et vérifie une charge QR unique par numéro de série
- test 2 : OK ne liste dans la section QR que les produits conformes ou validés

### stock
- test 1 : OK calcule le stock local par lot en excluant les produits distribués

### subscriptions
- test 1 : OK vérifie l’accès à une fonctionnalité du forfait actif
