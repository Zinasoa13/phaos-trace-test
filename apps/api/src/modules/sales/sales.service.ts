/**
 * Tâche 20.1 — Alias de service pour la couche « Ventes ».
 *
 * Le domaine est historiquement nommé `ventes` dans le code PHAOS TRACE.
 * Ce fichier expose le même service sous le nom `SalesService` attendu par
 * les spécifications de vérification, sans dupliquer la logique métier.
 */
export { VentesService as SalesService } from '../ventes/ventes.service';
