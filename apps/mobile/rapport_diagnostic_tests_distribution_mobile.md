# Rapport de tests et diagnostic — distribution mobile

## Résultat synthétique

- **Tests automatisés : 11 réussis, 0 échec**, répartis dans les deux suites demandées.
- **TypeScript mobile : réussi** avec `pnpm --filter mobile exec tsc --noEmit`.
- **Build API : réussi** avec `pnpm --filter api run build`.
- **Bundle Web : réussi** avec `pnpm --filter web exec vite build`.
- **Build Web complet : bloqué par des erreurs TypeScript préexistantes** dans `ProduitDetailPage.tsx`, `RechercheProduitPage.tsx` et `AlertesSection.tsx`. Aucune erreur n’a été signalée dans la nouvelle page de suivi ni dans le client Web des distributions. Vite signale aussi un bundle JavaScript supérieur à 500 kB, sans bloquer la compilation.
- **Essais sur appareil physique : non réalisés** dans cet environnement. Les scénarios réels Wi-Fi, GPS, permissions et reconnexion doivent encore être vérifiés sur un téléphone.

La demande de rapport fournie s’interrompt après « contenant impérativement : »; les exigences qui auraient suivi ne sont donc pas connues. Ce rapport couvre les scénarios explicitement décrits.

## Résultats TU-01 à TU-09

| Test | Résultat | Vérification |
|---|---|---|
| TU-01 | Réussi | Un réseau connecté avec `isInternetReachable: false` tente l’envoi HTTP et ne met pas la distribution en file. |
| TU-02 | Réussi | Le POST reçoit le produit sélectionné, le ménage et les coordonnées GPS. |
| TU-03 | Réussi | Après le premier 401, le JWT est renouvelé et le POST est rejoué une fois avec le nouveau token. |
| TU-04 | Réussi | Si le renouvellement échoue, l’erreur indique une session expirée et n’est pas traitée comme une panne réseau. |
| TU-05 | Réussi | Le 403 est remonté comme un refus d’accès, sans mise en file. |
| TU-06 | Réussi | Le message métier d’une réponse 422 est conservé et n’est pas remplacé par un succès hors ligne. |
| TU-07 | Réussi | Avec `isConnected: false`, aucun POST n’est tenté et la distribution est ajoutée à la file locale. |
| TU-08 | Réussi | Une erreur de transport est classée comme telle; la distribution est mise en file locale et le compteur d’attente augmente. |
| TU-09 | Réussi | À la reconnexion, la file est rejouée, l’entrée est supprimée après succès et le compteur revient à zéro. |

TU-08 est couvert par plusieurs vérifications ciblées dans les deux suites (classification de l’erreur, routage vers la file et incrément du compteur), d’où 11 tests exécutés pour les 9 scénarios fonctionnels.

## Diagnostic du flux

1. **En ligne / réseau local** : la décision d’envoyer repose sur `isConnected`. L’absence d’accès Internet public (`isInternetReachable: false`) ne bloque donc pas une API accessible sur le réseau local.
2. **Session expirée** : un 401 déclenche une tentative unique de renouvellement silencieux, puis un rejeu du POST. Si le renouvellement échoue, l’utilisateur doit se reconnecter; l’erreur n’est pas enregistrée comme distribution hors ligne.
3. **Erreur d’autorisation ou métier** : les réponses HTTP 403 et les autres réponses non réussies conservent leur erreur et ne sont pas ajoutées à la file.
4. **Hors ligne réel** : une déconnexion explicite ou une erreur de transport sans réponse HTTP ajoute la distribution et ses justificatifs à la file locale. Le compteur reflète le nombre d’éléments en attente.
5. **Reconnexion** : le service rejoue les éléments en attente. Une entrée n’est supprimée qu’après une réponse réussie; le compteur est ensuite recalculé.
6. **Visibilité Web** : une distribution encore uniquement locale n’est pas visible sur le serveur. Après acceptation par l’API, elle apparaît dans la vue Web avec le statut de stock, le statut QR et l’état/erreur de synchronisation Dolibarr.

## Vérifications manuelles restantes

Sur un appareil Android/iOS, vérifier avec le backend sur le même Wi-Fi : envoi avec Internet public indisponible, renouvellement après expiration réelle du JWT, refus GPS/permissions, coupure pendant l’envoi, puis reconnexion et contrôle de la file ainsi que de la vue Web. Ces essais physiques ne sont pas représentés par les tests unitaires.

## Commandes exécutées

```text
pnpm --filter mobile run test:unit -- --detectOpenHandles
pnpm --filter mobile exec tsc --noEmit
pnpm --filter api run build
pnpm --filter web run build
pnpm --filter web exec vite build
```

Le build Web complet s’arrête sur les erreurs TypeScript déjà présentes dans les fichiers cités plus haut. Le bundling Vite seul passe; le bundle signale un avertissement de taille.
