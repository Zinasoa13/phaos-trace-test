/**
 * Page d'activation par lot et gestion des QR codes (Tâche 4.5).
 *
 * Fonctionnalités :
 * - Compteurs en temps réel : total, en attente, activés (en stock), bloqués (anomalies).
 * - Sélection multi-lots et multi-QR codes.
 * - Bouton « Activer la sélection » avec confirmation, jauge de progression et mise à jour en direct vers les badges verts « Activé - En stock ».
 * - Visualisation des alertes critiques en temps réel (WebSocket).
 * - Modale d'alerte rouge en cas de blocage d'un ou plusieurs QR codes.
 * - Action corrective unitaire « Régénérer le QR code » directement depuis la liste sans rechargement de page.
 * - Téléchargement des planches d'étiquettes PDF A4 par lot.
 */
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { qrcodesApi } from '../services/qrcodes.api';
import type { QrActivationItem } from '../services/qrcodes.api';
import { ActivationLotTable } from '../components/ActivationLotTable';
import { AlerteBlocageModal } from '../components/alertes/AlerteBlocageModal';
import { AlertesCritiquesPanel } from '../components/alertes/AlertesCritiquesPanel';
import { useAlertesRealtime } from '../hooks/useAlertesRealtime';
import Modal from '../components/ui/Modal';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import { useAuthStore } from '../store/auth.store';

export const ActivationQrPage: React.FC = () => {
  const navigate = useNavigate();
  const logout = useAuthStore((state) => state.logout);
  const [items, setItems] = useState<QrActivationItem[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [notification, setNotification] = useState<{
    type: 'succes' | 'info' | 'erreur';
    message: string;
  } | null>(null);

  // Filtres
  const [filtreTexte, setFiltreTexte] = useState('');
  const [filtreLot, setFiltreLot] = useState('TOUS');

  // Sélections pour activation en masse
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [enCoursActivation, setEnCoursActivation] = useState(false);
  const [progression, setProgression] = useState<number | null>(null);
  const [confirmationActivationOuverte, setConfirmationActivationOuverte] = useState(false);
  const [qrPhysique, setQrPhysique] = useState('');
  const [produitPhysique, setProduitPhysique] = useState('');
  const [numeroSeriePhysique, setNumeroSeriePhysique] = useState('');
  const [photoPhysique, setPhotoPhysique] = useState<File | null>(null);
  const [activationPhysiqueEnCours, setActivationPhysiqueEnCours] = useState(false);

  // Régénération unitaire
  const [enCoursRegenerationId, setEnCoursRegenerationId] = useState<string | null>(null);

  // Modale d'alerte de blocage
  const [modalBlocageOuvert, setModalBlocageOuvert] = useState(false);
  const [modalElementsBloques, setModalElementsBloques] = useState<QrActivationItem[]>([]);
  const [modalMotif, setModalMotif] = useState<string | undefined>();

  // Panneau des alertes critiques (repliable)
  const [afficherPanelAlertes, setAfficherPanelAlertes] = useState(true);
  const [deconnexionEnCours, setDeconnexionEnCours] = useState(false);
  const requeteQrId = useRef(0);

  const handleLogout = async () => {
    if (deconnexionEnCours) return;
    setDeconnexionEnCours(true);
    try {
      await logout();
    } finally {
      navigate('/login', { replace: true });
      setDeconnexionEnCours(false);
    }
  };

  // Réception temps réel des alertes via WebSocket
  const { alertesRouges, connecte: wsConnecte, derniereAlerte } = useAlertesRealtime();

  // ---------------------------------------------------------------------------
  // Chargement des données
  // ---------------------------------------------------------------------------
  const chargerQrCodes = useCallback(async () => {
    const requeteId = ++requeteQrId.current;
    try {
      setChargement(true);
      setErreur(null);
      const data = await qrcodesApi.listerPourActivation();
      if (requeteId !== requeteQrId.current) return;
      setItems(data);
    } catch (err: any) {
      if (requeteId !== requeteQrId.current) return;
      console.error('Erreur chargement QR codes:', err);
      setErreur(err.message || 'Impossible de récupérer la liste des QR codes.');
    } finally {
      if (requeteId === requeteQrId.current) setChargement(false);
    }
  }, []);

  useEffect(() => {
    chargerQrCodes();
    return () => { requeteQrId.current += 1; };
  }, [chargerQrCodes]);

  // Actualisation automatique si une nouvelle alerte critique arrive par WebSocket
  useEffect(() => {
    if (derniereAlerte) {
      chargerQrCodes();
    }
  }, [derniereAlerte, chargerQrCodes]);

  // ---------------------------------------------------------------------------
  // Lots disponibles pour le filtre
  // ---------------------------------------------------------------------------
  const lotsDisponibles = useMemo(() => {
    const setLots = new Set<string>();
    items.forEach((item) => {
      if (item.reference_lot) setLots.add(item.reference_lot);
    });
    return Array.from(setLots).sort();
  }, [items]);

  // ---------------------------------------------------------------------------
  // Éléments filtrés
  // ---------------------------------------------------------------------------
  const itemsFiltres = useMemo(() => {
    return items.filter((item) => {
      if (filtreLot !== 'TOUS' && item.reference_lot !== filtreLot) {
        return false;
      }
      if (!filtreTexte.trim()) return true;

      const recherche = filtreTexte.toLowerCase().trim();
      const numSerie = (item.numero_serie || '').toLowerCase();
      const code = (item.code || '').toLowerCase();
      const modele = (item.modele || '').toLowerCase();
      const lot = (item.reference_lot || '').toLowerCase();

      return (
        numSerie.includes(recherche) ||
        code.includes(recherche) ||
        modele.includes(recherche) ||
        lot.includes(recherche)
      );
    });
  }, [items, filtreLot, filtreTexte]);

  // ---------------------------------------------------------------------------
  // Compteurs statistiques en temps réel
  // ---------------------------------------------------------------------------
  const compteurs = useMemo(() => {
    const total = items.length;
    const enAttente = items.filter((i) => i.statut === 'non-attribue').length;
    const actives = items.filter(
      (i) => i.statut === 'active' || i.statut_stock === 'en_stock',
    ).length;
    const bloques = items.filter((i) => i.statut === 'bloque').length;

    return { total, enAttente, actives, bloques };
  }, [items]);

  // ---------------------------------------------------------------------------
  // Gestion de la sélection
  // ---------------------------------------------------------------------------
  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleToggleSelectAll = (idsEligibles: string[]) => {
    const toutEstDejaSelectionne = idsEligibles.every((id) =>
      selectedIds.includes(id),
    );
    if (toutEstDejaSelectionne) {
      setSelectedIds((prev) => prev.filter((id) => !idsEligibles.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...idsEligibles])));
    }
  };

  // ---------------------------------------------------------------------------
  // Activation en masse avec jauge de progression
  // ---------------------------------------------------------------------------
  const handleActiverSelection = async () => {
    if (selectedIds.length === 0) return;

    // Vérifier si des éléments sélectionnés sont bloqués
    const elementsBloquesDansSelection = items.filter(
      (i) => selectedIds.includes(i.id) && i.statut === 'bloque',
    );

    if (elementsBloquesDansSelection.length > 0) {
      setModalElementsBloques(elementsBloquesDansSelection);
      setModalMotif(
        'La sélection contient des QR codes actuellement bloqués. Vous devez d’abord les régénérer ou les désélectionner avant de poursuivre l’activation.',
      );
      setModalBlocageOuvert(true);
      return;
    }

    setConfirmationActivationOuverte(true);
  };

  const confirmerActivation = async () => {
    setConfirmationActivationOuverte(false);

    setEnCoursActivation(true);
    setProgression(10);
    setNotification(null);

    try {
      // Étape 1 : Vérification préalable des doublons
      setProgression(30);
      const verification = await qrcodesApi.verifierDoublons(selectedIds);

      if (verification?.anomalies && verification.anomalies.length > 0) {
        const idsAnomalies = verification.anomalies.map((a) => a.id);
        const anomalieItems = items.filter((i) => idsAnomalies.includes(i.id));

        setModalElementsBloques(
          anomalieItems.length > 0 ? anomalieItems : (verification.anomalies as any),
        );
        setModalMotif(
          `${verification.anomalies.length} anomalie(s) de doublon ou d'intégrité détectée(s). L'activation est suspendue pour garantir la sécurité.`,
        );
        setModalBlocageOuvert(true);
        setEnCoursActivation(false);
        setProgression(null);
        return;
      }

      // Étape 2 : Activation transactionnelle ACID
      setProgression(70);
      const resultat = await qrcodesApi.activerEnMasse(selectedIds);
      setProgression(100);

      const nb = resultat?.nombre_actives ?? resultat?.nombreActives ?? selectedIds.length;
      setNotification({
        type: 'succes',
        message: `${nb} QR code(s) activé(s) avec succès ! Les produits sont désormais officiellement « Activé - En stock ».`,
      });

      // Vider la sélection
      setSelectedIds([]);

      // Recharger la liste pour afficher les badges verts
      await chargerQrCodes();
    } catch (err: any) {
      console.error('Erreur activation en masse:', err);
      setNotification({
        type: 'erreur',
        message: `Échec de l'activation en masse : ${err.message}`,
      });
    } finally {
      setEnCoursActivation(false);
      setTimeout(() => setProgression(null), 1000);
    }
  };

  const activerProduitPhysique = async (event: React.FormEvent) => {
    event.preventDefault();
    if ((!qrPhysique.trim() && !produitPhysique.trim()) ||
        !numeroSeriePhysique.trim() ||
        !photoPhysique) {
      setNotification({
        type: 'erreur',
        message: 'Le QR ou le produit, le numéro de série et la photo sont obligatoires.',
      });
      return;
    }

    setActivationPhysiqueEnCours(true);
    setNotification(null);
    try {
      const resultat = await qrcodesApi.activerQrPhysique({
        qrCode: qrPhysique.trim() || undefined,
        produitId: produitPhysique.trim() || undefined,
        numeroSerie: numeroSeriePhysique.trim(),
        photo: photoPhysique,
      });
      setNotification({
        type: 'succes',
        message: `QR ${resultat.code} activé et produit ${resultat.numero_serie} passé en stock.`,
      });
      setQrPhysique('');
      setProduitPhysique('');
      setNumeroSeriePhysique('');
      setPhotoPhysique(null);
      await chargerQrCodes();
    } catch (err: any) {
      setNotification({
        type: 'erreur',
        message: err.message || 'Échec de l’activation physique du QR code.',
      });
    } finally {
      setActivationPhysiqueEnCours(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Régénération unitaire sans rechargement de page
  // ---------------------------------------------------------------------------
  const handleRegenerer = async (item: QrActivationItem) => {
    try {
      setEnCoursRegenerationId(item.id);
      const res = (await qrcodesApi.regenerer(item.id, item.produit_id)) as {
        nouveauCodeQr?: { code?: string };
      };

      setNotification({
        type: 'succes',
        message: `Nouveau QR code "${res?.nouveauCodeQr?.code || 'généré'}" créé avec succès pour le produit ${item.numero_serie} (statut : non-attribué).`,
      });

      // Si présent dans la modale d'alerte, mettre à jour la modale
      setModalElementsBloques((prev) => prev.filter((i) => i.id !== item.id));

      // Recharger immédiatement la liste
      await chargerQrCodes();
    } catch (err: any) {
      console.error('Erreur régénération unitaire:', err);
      setNotification({ type: 'erreur', message: `Erreur lors de la régénération du QR code : ${err.message}` });
    } finally {
      setEnCoursRegenerationId(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Export Planches PDF A4
  // ---------------------------------------------------------------------------
  const handleExporterPdf = async () => {
    if (filtreLot === 'TOUS') {
      setNotification({ type: 'info', message: 'Sélectionnez un lot pour exporter sa planche d’étiquettes PDF.' });
      return;
    }
    try {
      const blob = await qrcodesApi.exporterPdfLot(filtreLot);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `planches_etiquettes_${filtreLot}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      setNotification({ type: 'erreur', message: `Erreur export PDF : ${err.message}` });
    }
  };

  return (
    <WorkspaceLayout tag="· COOKTRACE — Activation des QR codes">
    <div className="section-page activation-page space-y-6">
      {/* 1. En-tête de la page */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              Activation par Lot des QR Codes
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                wsConnecte
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  wsConnecte ? 'bg-emerald-600 animate-pulse' : 'bg-amber-500'
                }`}
              />
              {wsConnecte ? 'Temps Réel Actif' : 'Hors-ligne'}
            </span>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            Superadmin — Contrôle d'intégrité, levée d'alertes doublons et passage officiel en stock disponible.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={chargerQrCodes}
            disabled={chargement}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50 disabled:opacity-50 transition"
          >
            <span>⟳</span>
            <span>{chargement ? 'Actualisation...' : 'Actualiser'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={deconnexionEnCours}
            title="Déconnexion"
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 shadow-sm hover:bg-red-100 disabled:opacity-50 transition"
          >
            <span>⏻</span>
            <span>{deconnexionEnCours ? 'Déconnexion...' : 'Déconnexion'}</span>
          </button>
        </div>
      </div>

      {/* 2. Notification toast */}
      <form
        onSubmit={(event) => void activerProduitPhysique(event)}
        className="rounded-xl border border-blue-200 bg-blue-50 p-5"
      >
        <h2 className="text-lg font-bold text-gray-900">
          Activation physique d'un produit
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          Renseignez le QR scanné ou le produit, vérifiez le numéro de série et ajoutez la photo du produit étiqueté.
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="text-sm font-semibold text-gray-700">
            Code QR
            <input
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={qrPhysique}
              onChange={(event) => setQrPhysique(event.target.value)}
              placeholder="QR-..."
            />
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Produit (UUID)
            <input
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={produitPhysique}
              onChange={(event) => setProduitPhysique(event.target.value)}
              placeholder="Identifiant du produit"
            />
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Numéro de série
            <input
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={numeroSeriePhysique}
              onChange={(event) => setNumeroSeriePhysique(event.target.value)}
              required
            />
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Photo du produit étiqueté
            <input
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              type="file"
              accept="image/*"
              capture="environment"
              required
              onChange={(event) => setPhotoPhysique(event.target.files?.[0] ?? null)}
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={activationPhysiqueEnCours}
          className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          {activationPhysiqueEnCours ? 'Activation en cours...' : 'Activer le QR code'}
        </button>
      </form>

      {notification && (
        <div
          className={`flex items-center justify-between rounded-xl p-4 text-sm font-medium shadow-sm transition ${
            notification.type === 'succes'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : notification.type === 'erreur'
              ? 'bg-red-50 text-red-800 border border-red-200'
              : 'bg-blue-50 text-blue-800 border border-blue-200'
          }`}
        >
          <span>{notification.message}</span>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="font-bold hover:opacity-75 text-base px-2"
          >
            ×
          </button>
        </div>
      )}

      {/* 3. Cartes des compteurs statistiques en direct */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {/* Total */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
            Total QR Codes
          </p>
          <p className="mt-2 text-3xl font-extrabold text-gray-900">
            {compteurs.total}
          </p>
          <p className="mt-1 text-xs text-gray-400">Périmètre global inspecté</p>
        </div>

        {/* En attente d'activation */}
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
              En attente
            </p>
            <span className="h-2 w-2 rounded-full bg-amber-500" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-amber-900">
            {compteurs.enAttente}
          </p>
          <p className="mt-1 text-xs text-amber-700">Éligibles à l'activation</p>
        </div>

        {/* Activés - En stock */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
              Activés - En stock
            </p>
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-emerald-900">
            {compteurs.actives}
          </p>
          <p className="mt-1 text-xs text-emerald-700">Disponibles aux mouvements</p>
        </div>

        {/* Bloqués / Anomalies */}
        <div
          onClick={() => {
            const b = items.filter((i) => i.statut === 'bloque');
            if (b.length > 0) {
              setModalElementsBloques(b);
              setModalMotif('Liste complète des QR codes actuellement bloqués.');
              setModalBlocageOuvert(true);
            }
          }}
          className={`rounded-xl border p-5 shadow-sm cursor-pointer transition ${
            compteurs.bloques > 0
              ? 'border-red-300 bg-red-50/60 hover:bg-red-50'
              : 'border-gray-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <p
              className={`text-xs font-semibold uppercase tracking-wider ${
                compteurs.bloques > 0 ? 'text-red-800' : 'text-gray-500'
              }`}
            >
              Bloqués (Anomalies)
            </p>
            {compteurs.bloques > 0 && (
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
              </span>
            )}
          </div>
          <p
            className={`mt-2 text-3xl font-extrabold ${
              compteurs.bloques > 0 ? 'text-red-900' : 'text-gray-900'
            }`}
          >
            {compteurs.bloques}
          </p>
          <p
            className={`mt-1 text-xs ${
              compteurs.bloques > 0 ? 'text-red-700 font-medium' : 'text-gray-400'
            }`}
          >
            {compteurs.bloques > 0
              ? 'Cliquez pour voir & régénérer'
              : 'Aucun blocage'}
          </p>
        </div>
      </div>

      {/* 4. Panneau des alertes critiques temps réel (DOUBLON_QR) */}
      {alertesRouges.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 bg-red-50/80 border-b border-red-200">
            <div className="flex items-center gap-2 text-sm font-bold text-red-900">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white text-xs">
                !
              </span>
              <span>
                Registre des Alertes Critiques ({alertesRouges.length} active(s))
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAfficherPanelAlertes((prev) => !prev)}
              className="text-xs font-semibold text-red-800 hover:text-red-950 underline"
            >
              {afficherPanelAlertes ? 'Masquer' : 'Afficher'}
            </button>
          </div>
          {afficherPanelAlertes && (
            <div className="p-4">
              <AlertesCritiquesPanel
                onVoirProduit={(serie) => setFiltreTexte(serie)}
                onRegenerer={() => chargerQrCodes()}
              />
            </div>
          )}
        </div>
      )}

      {/* 5. Barre d'outils, filtres et actions de lot */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        {/* Recherche et filtres */}
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={filtreTexte}
            onChange={(e) => setFiltreTexte(e.target.value)}
            placeholder="Rechercher (série, code QR, modèle)..."
            className="w-64 rounded-lg border border-gray-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />

          <select
            value={filtreLot}
            onChange={(e) => setFiltreLot(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 bg-white focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          >
            <option value="TOUS">Tous les lots ({items.length})</option>
            {lotsDisponibles.map((lot) => (
              <option key={lot} value={lot}>
                Lot : {lot}
              </option>
            ))}
          </select>

          {filtreLot !== 'TOUS' && (
            <button
              type="button"
              onClick={handleExporterPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 transition shadow-sm"
            >
              <span>📄</span>
              <span>Planche PDF A4</span>
            </button>
          )}

          {(filtreTexte || filtreLot !== 'TOUS') && (
            <button
              type="button"
              onClick={() => {
                setFiltreTexte('');
                setFiltreLot('TOUS');
              }}
              className="text-xs text-gray-500 hover:text-gray-800 underline"
            >
              Réinitialiser
            </button>
          )}
        </div>

        {/* Bouton d'action principal avec jauge */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {progression !== null && (
            <div className="w-48 bg-gray-200 rounded-full h-2 overflow-hidden self-center">
              <div
                className="bg-emerald-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${progression}%` }}
              />
            </div>
          )}

          <button
            type="button"
            disabled={selectedIds.length === 0 || enCoursActivation}
            onClick={handleActiverSelection}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-md hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 transition"
          >
            {enCoursActivation ? (
              <>
                <span className="animate-spin text-sm">⟳</span>
                <span>Activation en cours...</span>
              </>
            ) : (
              <>
                <span>✓</span>
                <span>Activer la sélection ({selectedIds.length})</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 6. Tableau principal d'activation */}
      {chargement ? (
        <div className="rounded-xl border border-gray-200 bg-white p-12 text-center text-sm text-gray-500 animate-pulse">
          Chargement des lots et vérification d'intégrité en cours...
        </div>
      ) : erreur ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
          <p className="font-semibold">Erreur de chargement</p>
          <p className="mt-1">{erreur}</p>
          <button
            onClick={chargerQrCodes}
            className="mt-3 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            Réessayer
          </button>
        </div>
      ) : (
        <ActivationLotTable
          items={itemsFiltres}
          selectedIds={selectedIds}
          enCoursRegenerationId={enCoursRegenerationId}
          onToggleSelect={handleToggleSelect}
          onToggleSelectAll={handleToggleSelectAll}
          onRegenerer={handleRegenerer}
        />
      )}

      {/* 7. Modale d'alerte rouge de blocage */}
      <AlerteBlocageModal
        ouvert={modalBlocageOuvert}
        elementsBloques={modalElementsBloques}
        motifGlobal={modalMotif}
        enCoursRegenerationId={enCoursRegenerationId}
        onRegenerer={handleRegenerer}
        onFermer={() => setModalBlocageOuvert(false)}
      />
      {confirmationActivationOuverte && <Modal title="Confirmer l’activation des QR codes" onClose={() => setConfirmationActivationOuverte(false)}>
        <p>Vous allez activer officiellement <strong>{selectedIds.length} QR code(s)</strong> et faire passer les produits correspondants en stock disponible.</p>
        <div className="form-actions"><button className="btn" onClick={() => setConfirmationActivationOuverte(false)}>Annuler</button><button className="btn primary" onClick={() => void confirmerActivation()}>Confirmer l’activation</button></div>
      </Modal>}
    </div>
    </WorkspaceLayout>
  );
};

export default ActivationQrPage;
