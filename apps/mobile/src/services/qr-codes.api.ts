import {
  estElementTraite,
  marquerElementsTraites,
} from '../database/offline-db';

import { authenticatedFetch } from './api-client';
import { API_BASE_URL as API_BASE } from './api-base';
import { ajouterFichierAuFormulaire } from './form-data-file';

export async function activerQrPhysique(payload: {
  qrCode?: string;
  produitId?: string;
  numeroSerie: string;
  photoUri: string;
  photoName?: string;
  photoType?: string;
}): Promise<Record<string, unknown>> {
  const qrCode = payload.qrCode?.trim();
  const numeroSerie = payload.numeroSerie.trim();
  const produitId = payload.produitId?.trim();
  if (
    (qrCode && await estElementTraite('activation_qr', qrCode)) ||
    (produitId && await estElementTraite('activation_qr', produitId)) ||
    (numeroSerie &&
      await estElementTraite('activation_numero_serie', numeroSerie))
  ) {
    throw new Error('Ce QR code ou produit a déjà été activé sur cet appareil.');
  }

  const form = new FormData();
  if (qrCode) form.append('qr_code', qrCode);
  if (produitId) form.append('produit_id', produitId);
  form.append('numero_serie', numeroSerie);
  await ajouterFichierAuFormulaire(form, 'photo', {
    uri: payload.photoUri,
    name: payload.photoName || 'activation-qr.jpg',
    type: payload.photoType || 'image/jpeg',
  });

  // `authenticatedFetch` rafraîchit le jeton si nécessaire et vide la session
  // locale sur un 401 définitif : la garde de navigation redirige alors vers
  // l'écran de connexion (au lieu de laisser l'utilisateur bloqué ici).
  const response = await authenticatedFetch(
    `${API_BASE}/api/v1/qr-codes/activate`,
    {
      method: 'POST',
      headers: { 'x-channel': 'MOBILE' },
      body: form,
    },
  );

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(body.message)
      ? body.message.join(', ')
      : body.message;
    throw new Error(message || 'Échec de l’activation du QR code.');
  }
  await Promise.all([
    ...(qrCode
      ? [marquerElementsTraites('activation_qr', [qrCode], 'synced')]
      : []),
    marquerElementsTraites('activation_numero_serie', [numeroSerie], 'synced'),
    ...(produitId
      ? [marquerElementsTraites('activation_qr', [produitId], 'synced')]
      : []),
  ]);
  return body.data ?? body;
}
