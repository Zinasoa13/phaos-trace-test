import { Organization } from '../organizations/entities/organization.entity';
import { OrganizationType } from '../../common/enums';
import { regionDepuisCoordonnees } from '../../common/constants/madagascar-regions';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { Retour } from './entities/retour.entity';
import { Produit, StatutStock } from '../products/entities/produit.entity';
import {
  ENTREPOT_DEFAUT_ID,
  Entrepot,
} from '../entrepots/entities/entrepot.entity';
import { CodeQR, StatutCodeQr } from '../qr/entities/code-qr.entity';
import {
  PiecePreuve,
  TypeSourcePiecePreuve,
} from '../proofs/entities/piece-preuve.entity';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../../common/enums';
import { CreateReturnDto } from './dto/create-return.dto';

export interface EntrepriseEntrepotsSav {
  /** null pour le groupe des entrepôts sans entreprise. */
  id: string | null;
  nom: string;
  entrepots: Array<{
    id: string;
    nom: string;
    code: string;
    region: string | null;
    is_default: boolean;
  }>;
}

@Injectable()
export class RetoursService {
  private readonly logger = new Logger(RetoursService.name);
  private readonly storageDir: string;

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Retour)
    private readonly retourRepository: Repository<Retour>,
    @InjectRepository(Produit)
    private readonly produitRepository: Repository<Produit>,
    @InjectRepository(Entrepot)
    private readonly entrepotRepository: Repository<Entrepot>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
  ) {
    const configuredPath = process.env.SAV_STORAGE_PATH || 'uploads/sav';
    this.storageDir = path.resolve(process.cwd(), configuredPath);
  }

  private async persisterPhoto(
    buffer: Buffer,
    mimetype: string,
  ): Promise<string> {
    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true });
    }
    const ext = mimetype.includes('png') ? 'png' : 'jpg';
    const nomFichier = `retour-${Date.now()}-${randomUUID()}.${ext}`;
    await fs.promises.writeFile(path.join(this.storageDir, nomFichier), buffer);
    return `/uploads/sav/${nomFichier}`;
  }

  /**
   * Toutes les entreprises de la base avec leurs entrepôts, pour que l'agent
   * terrain choisisse l'entreprise puis l'entrepôt de réintégration d'un
   * retour SAV. Les entrepôts rattachés à aucune entreprise (ex. entrepôt par
   * défaut) sont regroupés à part.
   */
  async listerEntreprisesAvecEntrepots(): Promise<EntrepriseEntrepotsSav[]> {
    const [entreprises, entrepots] = await Promise.all([
      this.dataSource.getRepository(Organization).find({
        where: { type: OrganizationType.ENTREPRISE },
        select: { id: true, name: true },
        order: { name: 'ASC' },
      }),
      this.entrepotRepository.find({
        relations: { organizations: true },
        order: { is_default: 'DESC', nom: 'ASC' },
      }),
    ]);

    const groupes = new Map<string, EntrepriseEntrepotsSav>();
    for (const entreprise of entreprises) {
      groupes.set(entreprise.id, {
        id: entreprise.id,
        nom: entreprise.name,
        entrepots: [],
      });
    }
    const nonRattaches: EntrepriseEntrepotsSav = {
      id: null,
      nom: 'Entrepôts non rattachés à une entreprise',
      entrepots: [],
    };
    for (const entrepot of entrepots) {
      const item = {
        id: entrepot.id,
        nom: entrepot.nom,
        code: entrepot.code,
        region: entrepot.region ?? null,
        is_default: entrepot.is_default,
      };
      const rattachements = (entrepot.organizations ?? []).filter((org) =>
        groupes.has(org.id),
      );
      if (rattachements.length === 0) nonRattaches.entrepots.push(item);
      for (const org of rattachements) groupes.get(org.id)!.entrepots.push(item);
    }

    const resultat = Array.from(groupes.values());
    if (nonRattaches.entrepots.length > 0) resultat.push(nonRattaches);
    return resultat;
  }

  async listerRetours(): Promise<Retour[]> {
    return this.retourRepository.find({
      relations: {
        produit: true,
        entrepot: true,
        agent: true,
        piecesPreuve: true,
      },
      order: { date_retour: 'DESC' },
    });
  }

  async creerRetour(
    dto: CreateReturnDto,
    fichiers: Express.Multer.File[],
    agentId: string,
  ): Promise<Retour> {
    if (!fichiers?.length && !dto.photos_urls?.length) {
      throw new BadRequestException(
        'Au moins une photo justificative est obligatoire.',
      );
    }

    const produit = dto.produit_id
      ? await this.produitRepository.findOne({ where: { id: dto.produit_id } })
      : await this.produitRepository.findOne({
          where: { numero_serie: dto.numero_serie?.trim() },
        });

    if (!produit) {
      throw new NotFoundException(
        'Produit retourné introuvable avec cet identifiant ou numéro de série.',
      );
    }

    const entrepot =
      (await this.entrepotRepository.findOne({
        where: { id: dto.entrepot_id },
      })) ||
      (await this.entrepotRepository.findOne({
        where: { id: ENTREPOT_DEFAUT_ID },
      }));

    if (!entrepot) {
      throw new NotFoundException(
        `Entrepôt de réintégration "${dto.entrepot_id}" introuvable.`,
      );
    }
    // Région saisie, sinon déduite de la position GPS du mouvement, sinon
    // région de l'entrepôt.
    const region =
      dto.region?.trim() ||
      regionDepuisCoordonnees(dto.latitude, dto.longitude) ||
      entrepot.region?.trim();
    if (!region) {
      throw new BadRequestException(
        'La région du lieu de retour doit être renseignée.',
      );
    }

    const urlsPhotos: Array<{ url: string; mime: string }> = [];
    for (const f of fichiers ?? []) {
      urlsPhotos.push({
        url: await this.persisterPhoto(f.buffer, f.mimetype),
        mime: f.mimetype || 'image/jpeg',
      });
    }
    for (const url of dto.photos_urls ?? []) {
      if (url?.trim()) {
        urlsPhotos.push({ url: url.trim(), mime: 'image/jpeg' });
      }
    }

    const dateRetour = dto.date_retour ? new Date(dto.date_retour) : new Date();

    const retourEnregistre = await this.dataSource.transaction(
      async (manager) => {
        const retourRepo = manager.getRepository(Retour);
        const prodRepo = manager.getRepository(Produit);
        const entrepotRepo = manager.getRepository(Entrepot);
        const qrRepo = manager.getRepository(CodeQR);
        const preuveRepo = manager.getRepository(PiecePreuve);

        const retour = await retourRepo.save(
          retourRepo.create({
            produit_id: produit.id,
            agent_id: agentId,
            entrepot_id: entrepot.id,
            motif: dto.motif.trim(),
            latitude: dto.latitude,
            longitude: dto.longitude,
            region,
            date_retour: dateRetour,
          }),
        );

        // Réintégration stock de l'entrepôt (+1)
        entrepot.stock_disponible = (entrepot.stock_disponible ?? 0) + 1;
        await entrepotRepo.save(entrepot);

        // Remise en stock du produit
        produit.statut_stock = StatutStock.EN_STOCK;
        produit.entrepot_id = entrepot.id;
        await prodRepo.save(produit);

        // Réactivation du QR code associé
        if (produit.code_qr_id) {
          await qrRepo.update(
            { id: produit.code_qr_id },
            { statut: StatutCodeQr.ACTIVE },
          );
        }

        const preuves: PiecePreuve[] = [];
        for (const item of urlsPhotos) {
          preuves.push(
            await preuveRepo.save(
              preuveRepo.create({
                type_source: TypeSourcePiecePreuve.RETOUR,
                retour_id: retour.id,
                source_type: 'retour',
                source_id: retour.id,
                url_fichier: item.url,
                type_mime: item.mime,
                date_capture: dateRetour,
              }),
            ),
          );
        }

        retour.produit = produit;
        retour.entrepot = entrepot;
        retour.piecesPreuve = preuves;
        return retour;
      },
    );

    await this.auditService.log({
      userId: agentId,
      action: AuditAction.USER_UPDATE,
      entity: 'Retour',
      entityId: retourEnregistre.id,
      details: {
        section: 'SAV_RETOUR',
        produit_id: produit.id,
        numero_serie: produit.numero_serie,
        entrepot_id: entrepot.id,
        motif: retourEnregistre.motif,
        latitude: retourEnregistre.latitude,
        longitude: retourEnregistre.longitude,
        region: retourEnregistre.region,
        date_retour: retourEnregistre.date_retour,
      },
    });

    this.eventEmitter.emit('sav.retour.effectue', {
      retourId: retourEnregistre.id,
      produitId: produit.id,
      numeroSerie: produit.numero_serie,
      entrepotId: entrepot.id,
      stockDisponibleEntrepot: entrepot.stock_disponible,
      agentId,
      dateRetour: retourEnregistre.date_retour,
      latitude: retourEnregistre.latitude,
      longitude: retourEnregistre.longitude,
      region: retourEnregistre.region,
    });
    this.eventEmitter.emit('stock.mouvement', {
      mouvement_id: retourEnregistre.id,
      type: 'entree_sav_retour',
      produit_ids: [produit.id],
      latitude: retourEnregistre.latitude,
      longitude: retourEnregistre.longitude,
      region: retourEnregistre.region,
      date: retourEnregistre.date_retour,
    });

    this.logger.log(
      `[SAV RETOUR] Produit ${produit.numero_serie} réintégré dans ${entrepot.nom} (stock=${entrepot.stock_disponible})`,
    );

    return retourEnregistre;
  }
}
