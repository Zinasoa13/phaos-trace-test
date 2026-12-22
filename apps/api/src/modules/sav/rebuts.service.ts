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
import { Rebut } from './entities/rebut.entity';
import { Produit } from '../products/entities/produit.entity';
import { ProductsService } from '../products/products.service';
import {
  ENTREPOT_DEFAUT_ID,
  Entrepot,
} from '../entrepots/entities/entrepot.entity';
import {
  PiecePreuve,
  TypeSourcePiecePreuve,
} from '../proofs/entities/piece-preuve.entity';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../../common/enums';
import { CreateScrapDto } from './dto/create-scrap.dto';

@Injectable()
export class RebutsService {
  private readonly logger = new Logger(RebutsService.name);
  private readonly storageDir: string;

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Rebut)
    private readonly rebutRepository: Repository<Rebut>,
    @InjectRepository(Produit)
    private readonly produitRepository: Repository<Produit>,
    @InjectRepository(Entrepot)
    private readonly entrepotRepository: Repository<Entrepot>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly productsService: ProductsService,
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
    const nomFichier = `rebut-${Date.now()}-${randomUUID()}.${ext}`;
    await fs.promises.writeFile(path.join(this.storageDir, nomFichier), buffer);
    return `/uploads/sav/${nomFichier}`;
  }

  async listerRebuts(): Promise<Rebut[]> {
    return this.rebutRepository.find({
      relations: {
        produit: true,
        entrepot: true,
        agent: true,
        piecesPreuve: true,
      },
      order: { date_rebut: 'DESC' },
    });
  }

  async creerRebut(
    dto: CreateScrapDto,
    fichiers: Express.Multer.File[],
    agentId: string,
  ): Promise<Rebut> {
    if (!fichiers?.length && !dto.photos_urls?.length) {
      throw new BadRequestException(
        'Au moins une photo de preuve du dommage est obligatoire.',
      );
    }

    const produit = dto.produit_id
      ? await this.produitRepository.findOne({ where: { id: dto.produit_id } })
      : await this.produitRepository.findOne({
          where: { numero_serie: dto.numero_serie?.trim() },
        });

    if (!produit) {
      throw new NotFoundException(
        'Produit à mettre au rebut introuvable avec cet identifiant ou numéro de série.',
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
        `Entrepôt "${dto.entrepot_id}" introuvable.`,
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
        'La région du lieu de mise au rebut doit être renseignée.',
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

    const dateRebut = dto.date_rebut ? new Date(dto.date_rebut) : new Date();

    const rebutEnregistre = await this.dataSource.transaction(
      async (manager) => {
        const rebutRepo = manager.getRepository(Rebut);
        const entrepotRepo = manager.getRepository(Entrepot);
        const preuveRepo = manager.getRepository(PiecePreuve);

        const rebut = await rebutRepo.save(
          rebutRepo.create({
            produit_id: produit.id,
            agent_id: agentId,
            entrepot_id: entrepot.id,
            motif: dto.motif.trim(),
            latitude: dto.latitude,
            longitude: dto.longitude,
            region,
            date_rebut: dateRebut,
          }),
        );

        // Décrémentation définitive du stock de l'entrepôt (-1)
        entrepot.stock_disponible = Math.max(
          0,
          (entrepot.stock_disponible ?? 0) - 1,
        );
        await entrepotRepo.save(entrepot);

        // Déclassement et blocage irréversible du produit et de son QR code
        await this.productsService.marquerProduitEtQrRebuteDefinitif(
          manager,
          produit,
        );

        const preuves: PiecePreuve[] = [];
        for (const item of urlsPhotos) {
          preuves.push(
            await preuveRepo.save(
              preuveRepo.create({
                type_source: TypeSourcePiecePreuve.REBUT,
                rebut_id: rebut.id,
                source_type: 'rebut',
                source_id: rebut.id,
                url_fichier: item.url,
                type_mime: item.mime,
                date_capture: dateRebut,
              }),
            ),
          );
        }

        rebut.produit = produit;
        rebut.entrepot = entrepot;
        rebut.piecesPreuve = preuves;
        return rebut;
      },
    );

    await this.auditService.log({
      userId: agentId,
      action: AuditAction.USER_UPDATE,
      entity: 'Rebut',
      entityId: rebutEnregistre.id,
      details: {
        section: 'SAV_REBUT',
        produit_id: produit.id,
        numero_serie: produit.numero_serie,
        entrepot_id: entrepot.id,
        motif: rebutEnregistre.motif,
        latitude: rebutEnregistre.latitude,
        longitude: rebutEnregistre.longitude,
        region: rebutEnregistre.region,
        date_rebut: rebutEnregistre.date_rebut,
      },
    });

    this.eventEmitter.emit('sav.rebut.confirme', {
      rebutId: rebutEnregistre.id,
      produitId: produit.id,
      numeroSerie: produit.numero_serie,
      entrepotId: entrepot.id,
      stockDisponibleEntrepot: entrepot.stock_disponible,
      motifBlocageQr: 'Matériel rebuté',
      agentId,
      dateRebut: rebutEnregistre.date_rebut,
      latitude: rebutEnregistre.latitude,
      longitude: rebutEnregistre.longitude,
      region: rebutEnregistre.region,
    });
    this.eventEmitter.emit('stock.mouvement', {
      mouvement_id: rebutEnregistre.id,
      type: 'sortie_sav_rebut',
      produit_ids: [produit.id],
      latitude: rebutEnregistre.latitude,
      longitude: rebutEnregistre.longitude,
      region: rebutEnregistre.region,
      date: rebutEnregistre.date_rebut,
    });

    this.logger.warn(
      `[SAV REBUT] Produit ${produit.numero_serie} déclassé en REFORME (QR bloqué)`,
    );

    return rebutEnregistre;
  }
}
