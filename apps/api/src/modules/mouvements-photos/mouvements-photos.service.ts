import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { AuditAction } from '../../common/enums';
import { AuditService } from '../audit/audit.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { FiltreMouvementsPhotosDto } from './dto/filtre-mouvements-photos.dto';
import { SQL_PHOTOS_MOUVEMENTS } from './mouvements-photos.sql';

/** Évènement WebSocket diffusé aux superadmins après chaque mouvement. */
export const EVENEMENT_PHOTOS_MAJ = 'mouvements_photos_maj';

const FUSEAU_HORAIRE = 'Indian/Antananarivo';

export interface PhotoMouvement {
  id: string;
  type_mime: string;
  date_capture: Date;
  /** PHOTO : photo terrain ; FACTURE : facture de paiement du mouvement. */
  nature: 'PHOTO' | 'FACTURE';
  type_mouvement: string;
  mouvement_id: string;
  date_mouvement: Date | null;
  region: string | null;
  beneficiaire_type: string | null;
  beneficiaire_nom: string | null;
  numero_serie: string | null;
  entreprise_id: string | null;
  entreprise_nom: string | null;
  projet_id: string | null;
  projet_nom: string | null;
  ministere_id: string | null;
  ministere_nom: string | null;
  /** Rang de la pièce dans son mouvement (1, 2…) et nombre de pièces de même nature. */
  rang: number;
  nombre_photos_mouvement: number;
  /** Nom normalisé proposé au téléchargement. */
  nom_fichier: string;
}

interface LignePhoto extends Omit<
  PhotoMouvement,
  'nom_fichier' | 'rang' | 'nombre_photos_mouvement'
> {
  url_fichier: string;
  rang: string | number;
  nombre_photos_mouvement: string | number;
}

/** Retire les caractères interdits dans un nom de fichier et les accents. */
function nettoyerSegment(
  valeur: string | null | undefined,
  repli: string,
): string {
  const propre = Array.from((valeur ?? '').normalize('NFD'))
    // Accents (diacritiques combinants) et caractères de contrôle retirés.
    .filter((c) => {
      const code = c.charCodeAt(0);
      return code >= 0x20 && (code < 0x300 || code > 0x36f);
    })
    .join('')
    .replace(/[\\/:*?"<>|[\]]/g, ' ')
    .trim()
    .replace(/\s+/g, '-');
  return propre || repli;
}

/** Date JJMMAAAA à l'heure de Madagascar. */
function dateJJMMAAAA(date: Date | null): string {
  if (!date) return 'SANS-DATE';
  const parties = new Intl.DateTimeFormat('fr-FR', {
    timeZone: FUSEAU_HORAIRE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(new Date(date));
  const partie = (type: string) =>
    parties.find((p) => p.type === type)?.value ?? '';
  return `${partie('day')}${partie('month')}${partie('year')}`;
}

function extensionFichier(url: string, typeMime: string): string {
  const depuisUrl = path.extname(url.split(/[?#]/)[0]).toLowerCase();
  if (depuisUrl) return depuisUrl;
  if (typeMime.includes('png')) return '.png';
  if (typeMime.includes('webp')) return '.webp';
  if (typeMime.includes('pdf')) return '.pdf';
  return '.jpg';
}

/**
 * Nom de téléchargement :
 *  - distribution : [PHAOS][NOMPROJET]TYPEMOUVEMENT_ID_REGION_JJMMAAAA
 *  - autres mouvements : [PHAOS][NOMENTREPRISE]TYPEMOUVEMENT_ID_REGION_JJMMAAAA
 * Une facture de paiement est préfixée : …]FACTURE_TYPEMOUVEMENT_ID_…
 * ID = identifiant court du mouvement (8 premiers caractères de son UUID, en
 * majuscules) : deux mouvements du même jour ne donnent jamais le même nom.
 * Un suffixe -2, -3… distingue les photos suivantes d'un même mouvement.
 */
export function nomFichierPhoto(ligne: {
  nature?: string;
  type_mouvement: string;
  mouvement_id: string;
  projet_nom: string | null;
  entreprise_nom: string | null;
  region: string | null;
  date_mouvement: Date | null;
  date_capture: Date;
  rang: number;
  nombre_photos_mouvement: number;
  url_fichier: string;
  type_mime: string;
}): string {
  const estDistribution = ligne.type_mouvement.startsWith('DISTRIBUTION');
  const organisation = estDistribution
    ? nettoyerSegment(ligne.projet_nom, 'SANS-PROJET')
    : nettoyerSegment(ligne.entreprise_nom, 'SANS-ENTREPRISE');
  const region = nettoyerSegment(ligne.region, 'SANS-REGION');
  const date = dateJJMMAAAA(ligne.date_mouvement ?? ligne.date_capture);
  const idCourt = ligne.mouvement_id
    .replace(/-/g, '')
    .slice(0, 8)
    .toUpperCase();
  const suffixe =
    ligne.nombre_photos_mouvement > 1 && ligne.rang > 1 ? `-${ligne.rang}` : '';
  const type =
    ligne.nature === 'FACTURE'
      ? `FACTURE_${ligne.type_mouvement}`
      : ligne.type_mouvement;
  return `[PHAOS][${organisation}]${type}_${idCourt}_${region}_${date}${suffixe}${extensionFichier(
    ligne.url_fichier,
    ligne.type_mime,
  )}`;
}

@Injectable()
export class MouvementsPhotosService {
  private readonly logger = new Logger(MouvementsPhotosService.name);
  private readonly racines: Record<string, string> = {
    preuves: path.resolve(
      process.cwd(),
      process.env.PROOF_STORAGE_PATH ||
        process.env.INVENTAIRE_STORAGE_PATH ||
        'uploads/preuves',
    ),
    sav: path.resolve(
      process.cwd(),
      process.env.SAV_STORAGE_PATH || 'uploads/sav',
    ),
  };

  constructor(
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly gateway: NotificationsGateway,
  ) {}

  /** Requête de base : photos + rang dans le mouvement (avant filtres). */
  private requeteBase(): string {
    return `SELECT x.*,
                   ROW_NUMBER() OVER (PARTITION BY x.mouvement_id, x.nature ORDER BY x.date_capture, x.id) AS rang,
                   COUNT(*) OVER (PARTITION BY x.mouvement_id, x.nature) AS nombre_photos_mouvement
              FROM (${SQL_PHOTOS_MOUVEMENTS}) x`;
  }

  private versPhoto(ligne: LignePhoto): PhotoMouvement {
    const rang = Number(ligne.rang);
    const nombre = Number(ligne.nombre_photos_mouvement);
    const { url_fichier: _url, ...reste } = ligne;
    void _url;
    return {
      ...reste,
      rang,
      nombre_photos_mouvement: nombre,
      nom_fichier: nomFichierPhoto({
        ...ligne,
        rang,
        nombre_photos_mouvement: nombre,
      }),
    };
  }

  async lister(filtres: FiltreMouvementsPhotosDto) {
    const conditions: string[] = [];
    const params: unknown[] = [];
    const ajouter = (sql: (p: string) => string, valeur: unknown) => {
      params.push(valeur);
      conditions.push(sql(`$${params.length}`));
    };

    if (filtres.mois) {
      ajouter(
        (p) =>
          `TO_CHAR(COALESCE(j.date_mouvement, j.date_capture) AT TIME ZONE '${FUSEAU_HORAIRE}', 'YYYY-MM') = ${p}`,
        filtres.mois,
      );
    }
    if (filtres.region?.trim()) {
      ajouter(
        (p) => `LOWER(TRIM(j.region)) = LOWER(TRIM(${p}))`,
        filtres.region,
      );
    }
    if (filtres.type_mouvement) {
      ajouter((p) => `j.type_mouvement = ${p}`, filtres.type_mouvement);
    }
    if (filtres.nature) {
      ajouter((p) => `j.nature = ${p}`, filtres.nature);
    }
    if (filtres.beneficiaire_type) {
      ajouter((p) => `j.beneficiaire_type = ${p}`, filtres.beneficiaire_type);
    }
    if (filtres.beneficiaire?.trim()) {
      ajouter(
        (p) => `j.beneficiaire_nom ILIKE ${p}`,
        `%${filtres.beneficiaire.trim().replace(/[%_\\]/g, (c) => `\\${c}`)}%`,
      );
    }
    if (filtres.entreprise_id) {
      ajouter((p) => `j.entreprise_id = ${p}::uuid`, filtres.entreprise_id);
    }
    if (filtres.ministere_id) {
      ajouter((p) => `j.ministere_id = ${p}::uuid`, filtres.ministere_id);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const limite = filtres.limite ?? 50;
    const page = filtres.page ?? 1;

    const [lignes, total] = (await Promise.all([
      this.dataSource.query(
        `SELECT j.* FROM (${this.requeteBase()}) j ${where}
          ORDER BY COALESCE(j.date_mouvement, j.date_capture) DESC, j.mouvement_id, j.rang
          LIMIT ${limite} OFFSET ${(page - 1) * limite}`,
        params,
      ),
      this.dataSource.query(
        `SELECT COUNT(*) AS total FROM (${this.requeteBase()}) j ${where}`,
        params,
      ),
    ])) as [LignePhoto[], Array<{ total: string }>];

    return {
      items: lignes.map((ligne) => this.versPhoto(ligne)),
      total: Number(total[0]?.total ?? 0),
      page,
      limite,
    };
  }

  /** Valeurs proposées dans les filtres (régions, entreprises, ministères, mois). */
  async options() {
    const lignes: Array<{
      regions: string[] | null;
      mois: string[] | null;
      entreprises: Array<{ id: string; nom: string }> | null;
      ministeres: Array<{ id: string; nom: string }> | null;
    }> = await this.dataSource.query(
      `WITH j AS (${SQL_PHOTOS_MOUVEMENTS})
       SELECT
         (SELECT ARRAY_AGG(DISTINCT r ORDER BY r) FROM (SELECT TRIM(region) AS r FROM j WHERE NULLIF(TRIM(region), '') IS NOT NULL) a) AS regions,
         (SELECT ARRAY_AGG(DISTINCT m ORDER BY m DESC) FROM (SELECT TO_CHAR(COALESCE(date_mouvement, date_capture) AT TIME ZONE '${FUSEAU_HORAIRE}', 'YYYY-MM') AS m FROM j) b) AS mois,
         (SELECT JSON_AGG(JSON_BUILD_OBJECT('id', o.id, 'nom', o.name) ORDER BY o.name)
            FROM organizations o WHERE o.type::text = 'ENTREPRISE') AS entreprises,
         (SELECT JSON_AGG(JSON_BUILD_OBJECT('id', o.id, 'nom', o.name) ORDER BY o.name)
            FROM organizations o WHERE o.type::text = 'MINISTERE') AS ministeres`,
    );
    const ligne = lignes[0];
    return {
      regions: ligne?.regions ?? [],
      mois: ligne?.mois ?? [],
      entreprises: ligne?.entreprises ?? [],
      ministeres: ligne?.ministeres ?? [],
    };
  }

  private async trouverLigne(id: string): Promise<LignePhoto> {
    const lignes: LignePhoto[] = await this.dataSource.query(
      `SELECT j.* FROM (${this.requeteBase()}) j WHERE j.id = $1`,
      [id],
    );
    if (!lignes[0])
      throw new NotFoundException('Photo ou facture introuvable.');
    return lignes[0];
  }

  /** Chemin disque d'une URL `/uploads/<dossier>/<fichier>` (anti-traversée). */
  private cheminDepuisUrl(url: string): string | null {
    const correspondance =
      /\/uploads\/(preuves|sav)\/([^/?#]+)(?:[?#].*)?$/.exec(url);
    if (!correspondance) return null;
    const racine = this.racines[correspondance[1]];
    let nom: string;
    try {
      nom = path.basename(decodeURIComponent(correspondance[2]));
    } catch {
      return null;
    }
    const chemin = path.join(racine, nom);
    return chemin.startsWith(racine + path.sep) ? chemin : null;
  }

  async fichier(id: string) {
    const ligne = await this.trouverLigne(id);
    const chemin = this.cheminDepuisUrl(ligne.url_fichier);
    if (!chemin || !fs.existsSync(chemin)) {
      throw new NotFoundException('Le fichier est introuvable sur le serveur.');
    }
    const photo = this.versPhoto(ligne);
    return {
      chemin,
      typeMime: ligne.type_mime || 'image/jpeg',
      nomFichier: photo.nom_fichier,
    };
  }

  async supprimer(id: string, utilisateurId: string) {
    const ligne = await this.trouverLigne(id);
    const estFacture = ligne.nature === 'FACTURE';
    if (estFacture) {
      // La facture est portée par le mouvement : on retire seulement le lien.
      const table = ligne.type_mouvement.startsWith('DISTRIBUTION')
        ? 'distributions'
        : 'ventes';
      await this.dataSource.query(
        `UPDATE ${table} SET facture_paiement_url = NULL WHERE id = $1`,
        [ligne.mouvement_id],
      );
    } else {
      await this.dataSource.query(`DELETE FROM pieces_preuve WHERE id = $1`, [
        id,
      ]);
    }

    // Le fichier n'est effacé que s'il n'est plus référencé nulle part.
    const references: Array<{ n: string }> = await this.dataSource.query(
      `SELECT (SELECT COUNT(*) FROM pieces_preuve WHERE url_fichier = $1)
            + (SELECT COUNT(*) FROM distributions WHERE facture_paiement_url = $1)
            + (SELECT COUNT(*) FROM ventes WHERE facture_paiement_url = $1) AS n`,
      [ligne.url_fichier],
    );
    const chemin = this.cheminDepuisUrl(ligne.url_fichier);
    if (chemin && Number(references[0]?.n ?? 0) === 0) {
      await fs.promises.unlink(chemin).catch((erreur: unknown) => {
        this.logger.warn(
          `Suppression du fichier ${chemin} impossible : ${String(erreur)}`,
        );
      });
    }

    await this.auditService.log({
      userId: utilisateurId,
      action: AuditAction.USER_UPDATE,
      entity: estFacture ? 'FacturePaiement' : 'PiecePreuve',
      entityId: id,
      details: {
        section: 'HISTORIQUE_MOUVEMENTS_PHOTOS',
        operation: estFacture ? 'SUPPRESSION_FACTURE' : 'SUPPRESSION_PHOTO',
        type_mouvement: ligne.type_mouvement,
        mouvement_id: ligne.mouvement_id,
        url_fichier: ligne.url_fichier,
      },
    });
    this.signalerMiseAJour('suppression');
    return { id };
  }

  private signalerMiseAJour(origine: string): void {
    this.gateway.diffuserAuRole('SUPERADMIN', EVENEMENT_PHOTOS_MAJ, {
      origine,
    });
  }

  // Synchronisation immédiate de la section après chaque mouvement enregistré.
  @OnEvent('distribution.enregistree')
  surDistribution(): void {
    this.signalerMiseAJour('distribution');
  }

  @OnEvent('vente.validee')
  surVente(): void {
    this.signalerMiseAJour('vente');
  }

  @OnEvent('sav.retour.effectue')
  surRetour(): void {
    this.signalerMiseAJour('retour');
  }

  @OnEvent('sav.rebut.confirme')
  surRebut(): void {
    this.signalerMiseAJour('rebut');
  }
}
