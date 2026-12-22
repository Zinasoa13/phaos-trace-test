import { useState, useEffect, useCallback } from 'react';
import * as Location from 'expo-location';

export interface CoordonneesGps {
  latitude: number;
  longitude: number;
  precisionMetres?: number | null;
  horodatage?: number;
}

export interface UseGeolocationState {
  coordonnees: CoordonneesGps | null;
  enChargement: boolean;
  erreur: string | null;
  permissionAccordee: boolean;
  rafraichirPosition: () => Promise<void>;
  demanderPermission: () => Promise<boolean>;
}

/**
 * Hook personnalisé gérant la demande d'autorisation et le prélèvement
 * automatique des coordonnées GPS courantes via expo-location.
 * Empêche toute saisie manuelle pour garantir l'intégrité de la traçabilité.
 */
export function useGeolocation(): UseGeolocationState {
  const [coordonnees, setCoordonnees] = useState<CoordonneesGps | null>(null);
  const [enChargement, setEnChargement] = useState<boolean>(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [permissionAccordee, setPermissionAccordee] = useState<boolean>(false);

  const releverPosition = useCallback(async () => {
    setEnChargement(true);
    setErreur(null);

    try {
      // 1. Contrôler les permissions existantes
      let { status } = await Location.getForegroundPermissionsAsync();

      if (status !== Location.PermissionStatus.GRANTED) {
        const demande = await Location.requestForegroundPermissionsAsync();
        status = demande.status;
      }

      if (status !== Location.PermissionStatus.GRANTED) {
        setPermissionAccordee(false);
        setErreur('Autorisation de géolocalisation refusée.');
        setEnChargement(false);
        return;
      }

      setPermissionAccordee(true);

      // 2. Acquisition automatique des coordonnées GPS avec haute précision
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Highest,
      });

      if (position && position.coords) {
        setCoordonnees({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          precisionMetres: position.coords.accuracy,
          horodatage: position.timestamp,
        });
      }
    } catch (err: any) {
      setErreur(
        err?.message || 'Impossible d’acquérir le signal GPS de l’appareil.',
      );
    } finally {
      setEnChargement(false);
    }
  }, []);

  const demanderPermission = useCallback(async (): Promise<boolean> => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      const accordee = status === Location.PermissionStatus.GRANTED;
      setPermissionAccordee(accordee);
      if (accordee) {
        await releverPosition();
      } else {
        setErreur('Accès à la position GPS refusé.');
      }
      return accordee;
    } catch (err: any) {
      setErreur(err?.message || 'Erreur lors de la demande d’autorisation.');
      return false;
    }
  }, [releverPosition]);

  useEffect(() => {
    releverPosition();
  }, [releverPosition]);

  return {
    coordonnees,
    enChargement,
    erreur,
    permissionAccordee,
    rafraichirPosition: releverPosition,
    demanderPermission,
  };
}
