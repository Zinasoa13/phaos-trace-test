/**
 * Ajoute un fichier local (photo, facture, preuve) à un `FormData`.
 *
 * Depuis Expo SDK 58 / React Native 0.88, le `fetch` global est celui d'Expo
 * (`expo/fetch`) : il ne gère pas les parties multipart propriétaires à React
 * Native (`{ uri, name, type }`) et lève « Unsupported FormDataPart
 * implementation ». On lui fournit donc un `File` de `expo-file-system`, qui
 * implémente l'interface Blob et expose `bytes()`.
 */

export interface FichierLocal {
  uri: string;
  name?: string | null;
  type?: string | null;
}

/**
 * `expo/fetch` (fetch global depuis SDK 58) attend des parties Blob/`File`.
 * Le fetch historique de React Native, réactivé par cette variable, attend au
 * contraire la forme propriétaire `{ uri, name, type }`.
 */
const UTILISE_FETCH_REACT_NATIVE =
  process.env.EXPO_PUBLIC_USE_RN_FETCH === '1' ||
  process.env.EXPO_PUBLIC_USE_RN_FETCH === 'true';

const EXTENSIONS_PAR_TYPE: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'application/pdf': '.pdf',
};

function extensionDepuisType(type: string | null | undefined): string {
  if (!type) return '';
  return EXTENSIONS_PAR_TYPE[type.toLowerCase()] ?? '';
}

/**
 * Convertit l'asset local en `File` Expo puis l'ajoute au formulaire.
 * En environnement de test (ou si le module natif est indisponible), on
 * retombe sur la forme React Native classique.
 */
export async function ajouterFichierAuFormulaire(
  formulaire: FormData,
  champ: string,
  fichier: FichierLocal | null | undefined,
): Promise<void> {
  if (!fichier?.uri) return;

  const nom = fichier.name?.trim() || `${champ}-${Date.now()}`;
  const type = fichier.type?.trim() || 'application/octet-stream';

  if (UTILISE_FETCH_REACT_NATIVE) {
    formulaire.append(champ, {
      uri: fichier.uri,
      name: nom,
      type,
    } as unknown as Blob);
    return;
  }

  let moduleDisponible = false;
  try {
    const { File, Paths } = await import('expo-file-system');
    moduleDisponible = true;
    let source = new File(fichier.uri);

    // Le type MIME d'un File Expo est déduit de l'extension. Si l'URI n'en a
    // pas, on copie le fichier dans le cache avec une extension fiable.
    if (!source.type) {
      const extension = extensionDepuisType(type);
      if (extension) {
        const destination = new File(
          Paths.cache,
          `phaos-upload-${Date.now()}-${Math.random().toString(36).slice(2, 10)}${extension}`,
        );
        await source.copy(destination);
        source = destination;
      }
    }

    formulaire.append(champ, source);
  } catch (erreur) {
    // Si le module Expo est chargé, l'échec vient du fichier lui-même : on le
    // remonte pour afficher une erreur explicite à l'utilisateur.
    if (moduleDisponible) throw erreur;

    // Repli pour les environnements de test qui ne chargent pas le module natif.
    formulaire.append(champ, {
      uri: fichier.uri,
      name: nom,
      type,
    } as unknown as Blob);
  }
}
