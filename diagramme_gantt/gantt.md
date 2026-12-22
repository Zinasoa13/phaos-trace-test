# Diagramme de Gantt — Développement de PHAOS TRACE

Ce diagramme retrace le développement du projet à partir des **9 rapports d'avancement** (08/10/2026 au 12/12/2026) et du **planning par sprints** (S1-S2 à S11-S12). Les tâches proches ont été regroupées ; la rédaction du mémoire et la présentation INSI sont regroupées dans une section distincte.

## Diagramme

```mermaid
---
config:
  theme: base
  themeVariables:
    taskBkgColor: "#ffecd0"
    taskBorderColor: "#ffcc80"
    doneTaskBkgColor: "#ffecd0"
    doneTaskBorderColor: "#ffcc80"
    activeTaskBkgColor: "#ffecd0"
    activeTaskBorderColor: "#ffcc80"
    sectionBkgColor: "#fff4e5"
    altSectionBkgColor: "#ffffff"
    sectionBkgColor2: "#fff4e5"
    taskTextColor: "#333333"
    taskTextOutsideColor: "#333333"
    taskTextLightColor: "#333333"
    taskTextDarkColor: "#333333"
  themeCSS: ".titleText, .sectionTitle, .taskText, .taskTextOutsideRight, .taskTextOutsideLeft, .tick text { font-weight: bold; }"
  gantt:
    leftPadding: 200
    sectionFontSize: 12
---
gantt
    title PHAOS TRACE - Planning de développement (Compact)
    dateFormat  YYYY-MM-DD
    axisFormat %d/%m

    section Cadrage Dolibarr (S0-S2)
    Analyse du CDC et besoins                  :done, a1, 2026-10-05, 2026-10-08
    Dolibarr de test, modules et API REST      :done, a2, 2026-10-05, 2026-10-16
    Mindmapping et flowcharts COOKTRACE        :done, a3, 2026-10-09, 2026-11-03

    section Conception (S3-S4)
    Matrice Dolibarr et choix architecture     :done, b1, 2026-10-19, 2026-10-26
    Analyse des existants (1 et 2)             :done, b2, 2026-10-26, 2026-11-09
    Diagrammes UML et MCD                      :done, b3, 2026-10-27, 2026-11-03
    Maquettes Figma                            :done, b4, 2026-11-05, 2026-11-11
    Analyse technologique                      :done, b5, 2026-11-05, 2026-11-09

    section Socle et Dolibarr (S5-S6)
    Création du projet et dépôt Github         :done, c1, 2026-11-09, 2026-11-13
    Intégration API Dolibarr, Produits, Catalogue :done, c2, 2026-11-13, 2026-11-22
    Intégration des QR codes                   :done, c3, 2026-11-19, 2026-11-23

    section Traçabilité, MVP (S7-S8)
    Comptes, rôles et authentification         :done, d1, 2026-11-23, 2026-12-04
    Import produits, lots et ménages (Excel)   :done, d2, 2026-11-23, 2026-12-12
    Fiches produits, contrôle et scoring       :done, d3, 2026-11-23, 2026-11-30
    Distribution terrain (gratuite, subventionnée) :done, d4, 2026-11-23, 2026-11-30
    Abonnements et contrôle d'accès            :done, d6, 2026-11-30, 2026-12-04
    Simulation distribution et traçabilité     :active, d7, 2026-12-04, 2026-12-15

    section Ventes et SAV (S8-S9)
    Ventes terrain (revendeur, ménage)         :done, e1, 2026-11-30, 2026-12-12
    Retour, rebut, garantie et suivi SAV       :done, e2, 2026-12-04, 2026-12-12
    KPI admin                                  :done, e3, 2026-12-04, 2026-12-12
    Tests (rapports, flux complet) et corrections :e4, 2026-12-14, 2026-12-20

    section Rédaction du mémoire
    Sommaire et introduction (1re partie)      :done, g1, 2026-11-05, 2026-11-09
    Introduction (2e partie) et présentation INSI :done, g2, 2026-11-09, 2026-11-11
    Rédaction Réalisation du projet            :done, g3, 2026-11-19, 2026-12-12
    Modification et finalisation de la Réalisation :active, g4, 2026-12-12, 2026-12-16

    section Jalons
    Évaluation 1 (encadreur pédagogique)       :milestone, m1, 2026-10-31, 0d
    Évaluation 2                               :milestone, m2, 2026-12-05, 0d
```

**Légende :** toutes les barres sont en orange clair. Les phases sont séparées par des bandes alternées orange très clair et blanc ; toutes les tâches sont terminées, sauf « Simulation distribution et traçabilité » et « Modification et finalisation de la Réalisation » (en cours) et « Tests (rapports, flux complet) et corrections » (planifiée).

## Sources des dates

| Rapport | Date | Ce qu'il apporte |
|---|---|---|
| r1 | 08/10/2026 | Analyse du CDC terminée, installation Dolibarr de test |
| r2 | 16/10/2026 | Modules et API REST Dolibarr terminés, mindmapping v1 |
| r3 | 26/10/2026 | Matrice Dolibarr, choix de l'architecture, flowchart complet, évaluation 1 prévue le 31/10 |
| r4 | 03/11/2026 | Mindmapping consolidé, diagrammes UML terminés, maquettes prévues le 05/11 |
| r5 | 09/11/2026 | Analyse des existants 2 et analyse technologique terminées, création du projet prévue le 13/11 |
| r6 | 19/11/2026 | Intégration API Dolibarr terminée, QR codes prévus le 23/11 |
| r7 | 30/11/2026 | QR codes, comptes, import Excel, distribution terrain terminés |
| r8 | 04/12/2026 | Abonnements et contrôle d'accès terminés, évaluation 2 le 05/12 |
| r9 | 12/12/2026 | Ventes, retour, rebut, garantie et SAV, KPI admin terminés |

## Correspondance avec le planning par sprints

| Planning initial | Livrable attendu | Phase du diagramme |
|---|---|---|
| S1-S2 | Matrice Dolibarr + note de cadrage | Cadrage Dolibarr |
| S3-S4 | Architecture validée | Conception |
| S5-S6 | Flux initial fonctionnel | Socle et Dolibarr |
| S7-S8 | MVP TRACE testé | Traçabilité, MVP |
| S9-S10 | MVP stabilisé | Ventes et SAV |
| S11-S12 | Version consolidée + transfert | Non représenté |

Les numéros de sprint des rapports ont glissé par rapport au planning initial (par exemple, la création du projet, prévue en S5, est terminée au S6) : les phases sont donc nommées par thème et les dates sont celles des rapports.

## Hypothèses

- **Début du projet** : le 05/10/2026 (lundi de la semaine du premier rapport) ; la date exacte n'est pas dans les rapports.
- **Fin des tâches terminées** : date du rapport qui les déclare « Terminé » ou échéance indiquée dans le rapport précédent.
- **Après le 12/12/2026** : aucun rapport postérieur n'existe. Les tests et corrections sont **planifiés** d'après le dernier rapport (semaine 9), sans statut confirmé. « Simulation distribution et traçabilité » est « en cours » dans r8 et r9.
- **Mémoire** : les dates de début suivent les rapports (05/11, 09/11, 19/11) ; « Introduction (2e partie) et présentation INSI » se termine à l'échéance du 11/11 ; « Rédaction Réalisation du projet » est terminée dans r9 (12/12) ; la modification et la finalisation sont « en cours » dans r9 avec une échéance au 16/12, sans rapport postérieur pour confirmer leur achèvement. L'évaluation 2 (05/12) est liée au livre mémoire dans r8.
- **Maquettes** : terminées d'après leur échéance (11/11/2026) ; elles ne figurent plus dans les rapports suivants.
- **Exclusions** : le transfert de stock et l'expédition, ainsi que le déploiement et le pilote (S10-S12), ne sont pas représentés dans le diagramme.
