import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { produitsApi } from '../../services/produits.api';
import { extraireNumeroSerieDuQr } from '../../services/qr-payload';
import { Bouton } from '../ui/Bouton';
import { couleurs, espace, rayon } from '../../theme';
import { CadreVisee } from '../ui/CadreVisee';

/**
 * Déduit le numéro de série d'un QR scanné :
 * - QR signé (URL `…/{numero_serie}?s=…`) → dernier segment de l'URL ;
 * - code interne `QR-…` → recherche du produit portant ce code ;
 * - sinon, la valeur lue est déjà un numéro de série.
 */
export async function resoudreNumeroSerieScanne(donnees: string): Promise<string> {
  const valeur = donnees.trim();
  const depuisUrl = extraireNumeroSerieDuQr(valeur);
  if (depuisUrl) return depuisUrl;
  if (/^QR-/i.test(valeur)) {
    try {
      const produits = await produitsApi.rechercher(valeur);
      const produit = produits.find((p) => p.codeQr?.code === valeur);
      if (produit) return produit.numero_serie;
    } catch {
      // On conserve la valeur brute : la fiche produit signalera l'erreur.
    }
  }
  return valeur;
}

interface ScanProduitInlineProps {
  /** Appelé une seule fois par scan, avec le numéro de série reconnu. */
  onNumeroSerie: (numeroSerie: string) => void;
  libelle?: string;
}

/**
 * Scanner QR intégré au formulaire : la caméra s'ouvre sur place (la page ne
 * change pas) et se ferme dès qu'un code est lu, ce qui évite les lectures en
 * boucle du même QR.
 */
export function ScanProduitInline({
  onNumeroSerie,
  libelle = 'Scanner le QR code',
}: ScanProduitInlineProps) {
  const [permission, demanderPermission] = useCameraPermissions();
  const [ouvert, setOuvert] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const verrou = useRef(false);

  async function ouvrir() {
    setMessage(null);
    if (!permission?.granted) {
      const reponse = await demanderPermission();
      if (!reponse.granted) {
        setMessage('L’accès à la caméra est nécessaire pour scanner le QR code.');
        return;
      }
    }
    verrou.current = false;
    setOuvert(true);
  }

  function lire(donnees: string) {
    if (verrou.current || !donnees.trim()) return;
    verrou.current = true;
    setOuvert(false);
    setMessage('Lecture du QR code…');
    void resoudreNumeroSerieScanne(donnees).then((numero) => {
      setMessage(null);
      onNumeroSerie(numero);
    });
  }

  return (
    <View style={styles.conteneur}>
      {ouvert ? (
        <>
          <View style={styles.cadreCamera}>
            <CameraView
              style={styles.camera}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => lire(data)}
            />
            <CadreVisee mode="qr" />
          </View>
          <Text style={styles.aide}>Cadrez le QR code collé sur le foyer.</Text>
          <Bouton
            titre="Fermer le scanner"
            variante="secondaire"
            taille="compact"
            pleineLargeur
            onPress={() => setOuvert(false)}
          />
        </>
      ) : (
        <Bouton
          titre={libelle}
          variante="sombre"
          icone="▣"
          pleineLargeur
          accessibilityHint="Ouvre la caméra pour lire le QR code du foyer"
          onPress={() => void ouvrir()}
        />
      )}
      {message ? (
        <Text accessibilityLiveRegion="polite" style={styles.aide}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}


const styles = StyleSheet.create({
  conteneur: { gap: espace.sm },
  cadreCamera: {
    height: 260,
    borderRadius: rayon.lg,
    overflow: 'hidden',
    backgroundColor: couleurs.encre,
    borderWidth: 1,
    borderColor: couleurs.encreBordure,
  },
  camera: { flex: 1 },
  aide: { fontSize: 12.5, lineHeight: 18, color: couleurs.texteSecondaire, textAlign: 'center' },
});
