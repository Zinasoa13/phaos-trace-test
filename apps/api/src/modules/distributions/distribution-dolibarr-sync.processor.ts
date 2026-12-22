import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DolibarrService } from '../dolibarr/dolibarr/dolibarr.service';
import {
  Distribution,
  StatutSynchronisationDolibarr,
} from './entities/distribution.entity/distribution.entity';

@Injectable()
export class DistributionDolibarrSyncProcessor
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(DistributionDolibarrSyncProcessor.name);
  private timer: NodeJS.Timeout | null = null;
  private isProcessing = false;

  constructor(
    @InjectRepository(Distribution)
    private readonly distributionsRepository: Repository<Distribution>,
    private readonly dolibarrService: DolibarrService,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  onModuleInit(): void {
    if (!process.env.DOLIBARR_WAREHOUSE_ID?.trim()) return;
    void this.traiterEnAttente();
    this.timer = setInterval(() => {
      void this.traiterEnAttente();
    }, 30_000);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async synchroniserDistribution(id: string): Promise<Distribution> {
    const distribution = await this.distributionsRepository.findOne({
      where: { id },
      relations: { produit: { entrepot: true } },
    });
    if (!distribution) {
      throw new Error(`Distribution "${id}" introuvable pour synchronisation.`);
    }
    if (
      distribution.dolibarr_sync_status ===
      StatutSynchronisationDolibarr.SYNCHRONISEE
    ) {
      return distribution;
    }

    try {
      await this.dolibarrService.enregistrerDistributionProduitDolibarr(
        distribution.id,
        distribution.produit,
        distribution.produit?.entrepot?.dolibarr_warehouse_id ?? null,
      );
      distribution.dolibarr_sync_status =
        StatutSynchronisationDolibarr.SYNCHRONISEE;
      distribution.dolibarr_sync_error = null;
    } catch (error) {
      distribution.dolibarr_sync_status =
        StatutSynchronisationDolibarr.EN_ATTENTE;
      distribution.dolibarr_sync_error =
        error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Synchronisation Dolibarr en attente pour la distribution ${id} : ${distribution.dolibarr_sync_error}`,
      );
      this.eventEmitter?.emit('distribution.dolibarr.echec', {
        distribution_id: distribution.id,
        erreur: distribution.dolibarr_sync_error,
      });
    }

    return this.distributionsRepository.save(distribution);
  }

  private async traiterEnAttente(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;
    try {
      const distributions = await this.distributionsRepository.find({
        where: {
          dolibarr_sync_status: StatutSynchronisationDolibarr.EN_ATTENTE,
        },
        order: { date_creation: 'ASC' },
        take: 25,
      });
      for (const distribution of distributions) {
        await this.synchroniserDistribution(distribution.id);
      }
    } catch (error) {
      this.logger.error(
        `Échec de lecture des distributions à synchroniser : ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.isProcessing = false;
    }
  }
}
