import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomInt, randomUUID } from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';

import {
  MoyenPaiementVente,
  StatutPaiementVente,
  TypeVente,
  Vente,
} from './entities/vente.entity';
import { VenteProduit } from './entities/vente-produit.entity';
import {
  Beneficiaire,
  CanalMenage,
  StatutAchatMenage,
  StatutValidationMenage,
  StatutVenteMenage,
  TypeOperationMenage,
} from '../beneficiaires/entities/beneficiaire.entity';
import {
  Produit,
  StatutStock,
  StatutVenteProduit,
} from '../products/entities/produit.entity';
import { CodeQR, StatutCodeQr } from '../qr/entities/code-qr.entity';
import {
  AlerteAnomalie,
  CouleurAlerte,
  GraviteAlerte,
  StatutAlerte,
  TypeAnomalie,
} from '../qr/entities/alerte-anomalie.entity';
import {
  PiecePreuve,
  TypeSourcePiecePreuve,
} from '../proofs/entities/piece-preuve.entity';
import { User } from '../identity/users/entities/user.entity';
import { Role } from '../identity/roles/entities/role.entity';
import { RoleName } from '../../common/enums';
import { PasswordHasherService } from '../../infrastructure/security/password-hasher.service';
import { DolibarrService } from '../dolibarr/dolibarr/dolibarr.service';
import { CreateVenteRevendeurDto } from './dto/create-vente-revendeur.dto';
import { CreateVenteMenageAgentDto } from './dto/create-vente-menage-agent.dto';
import { CreateVenteMenageRevendeurDto } from './dto/create-vente-menage-revendeur.dto';
import { definirGravite } from '../alertes/gravite-alerte';
import { controlerIntegriteQrMouvement } from '../qr/qr-integrity.helper';

export interface RevendeurExistant {
  id: string;
  nom: string;
  telephone: string;
  adresse_village_fokontany: string;
  region: string;
  nombre_ventes: number;
  derniere_vente: Date | null;
}

@Injectable()
export class VentesService {
  private readonly logger = new Logger(VentesService.name);
  private readonly repertoireFactures = path.resolve(
    process.cwd(),
    process.env.PROOF_STORAGE_PATH ||
      process.env.INVENTAIRE_STORAGE_PATH ||
      'uploads/preuves',
  );

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Vente)
    private readonly venteRepository: Repository<Vente>,
    @InjectRepository(Beneficiaire)
    private readonly beneficiaireRepository: Repository<Beneficiaire>,
    @InjectRepository(Produit)
    private readonly produitRepository: Repository<Produit>,
    @InjectRepository(CodeQR)
    private readonly codeQrRepository: Repository<CodeQR>,
    @InjectRepository(AlerteAnomalie)
    private readonly alerteRepository: Repository<AlerteAnomalie>,
    private readonly passwordHasher: PasswordHasherService,
    private readonly eventEmitter: EventEmitter2,
    private readonly dolibarrService: DolibarrService,
  ) {}

  private genererPinSecurise(): string {
    return String(randomInt(100000, 999999));
  }

  private async resoudreProduits(
    produitIds?: string[],
    numerosSerie?: string[],
    qrCode?: string,
    revendeurId?: string,
  ): Promise<Produit[]> {
    const ids = Array.from(new Set(produitIds ?? []));
    const series = Array.from(new Set(numerosSerie ?? []));
    const produits: Produit[] = [];

    if (ids.length > 0) {
      const found = await this.produitRepository.find({
        where: { id: In(ids) },
      });
      if (found.length !== ids.length) {
        throw new NotFoundException(
          'Un ou plusieurs produits sélectionnés sont introuvables.',
        );
      }
      produits.push(...found);
    }

    if (series.length > 0) {
      const found = await this.produitRepository.find({
        where: { numero_serie: In(series) },
      });
      if (found.length !== series.length) {
        throw new NotFoundException(
          'Un ou plusieurs numéros de série sont introuvables.',
        );
      }
      for (const p of found) {
        if (!produits.some((existing) => existing.id === p.id)) {
          produits.push(p);
        }
      }
    }

    if (produits.length === 0 && qrCode?.trim()) {
      const code = await this.codeQrRepository.findOne({
        where: { code: qrCode.trim() },
      });
      if (code?.produit_id) {
        const p = await this.produitRepository.findOne({
          where: { id: code.produit_id },
        });
        if (p) produits.push(p);
      } else {
        // Le « QR foyer » saisi est souvent le numéro de série imprimé sur le
        // produit (ex. PM463) et non la valeur d'un code QR : on le résout
        // aussi par numéro de série, sinon la vente n'est liée à aucun produit.
        const p = await this.produitRepository.findOne({
          where: { numero_serie: qrCode.trim() },
        });
        if (p) produits.push(p);
      }
    }

    for (const p of produits) {
      if (p.peutEtreDistribue() === false) {
        throw new BadRequestException(
          `Produit "${p.numero_serie}" verrouillé ou indisponible à la vente.`,
        );
      }
    }

    const venteProduitRepository = this.dataSource.getRepository(VenteProduit);
    for (const p of produits) {
      if (revendeurId) {
        const venteInitiale = await venteProduitRepository
          .createQueryBuilder('venteProduit')
          .innerJoinAndSelect('venteProduit.vente', 'vente')
          .where('venteProduit.produit_id = :produitId', { produitId: p.id })
          .orderBy('vente.date_creation', 'DESC')
          .addOrderBy('vente.date_vente', 'DESC')
          .getOne();

        if (
          !venteInitiale ||
          venteInitiale.vente?.type_vente !== TypeVente.VENTE_REVENDEUR ||
          venteInitiale.vente?.revendeur_cree_id !== revendeurId ||
          p.statut_vente !== StatutVenteProduit.VENTE_A_REVENDEUR
        ) {
          throw new BadRequestException(
            `Le produit "${p.numero_serie}" n'a pas été cédé à ce revendeur ou a déjà été revendu.`,
          );
        }
      }

      await controlerIntegriteQrMouvement({
        produit: p,
        codeQrRepository: this.codeQrRepository,
        alerteRepository: this.alerteRepository,
        typeMouvement: 'VENTE',
        autoriserReventeRevendeur: Boolean(revendeurId),
      });
    }

    return produits;
  }

  private async synchroniserVersDolibarr(
    vente: Vente,
    produits: Produit[],
  ): Promise<boolean> {
    try {
      await this.dolibarrService.synchroniserVenteDolibarr({
        venteId: vente.id,
        typeVente: vente.type_vente,
        nomAcheteur: vente.nom_acheteur,
        telephoneAcheteur: vente.telephone_acheteur,
        montantTotal: Number(vente.montant_total),
        produits,
      });
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Synchronisation Dolibarr non bloquante échouée pour vente ${vente.id} : ${message}`,
      );
      return false;
    }
  }

  private async enregistrerManqueFacture(
    manager: EntityManager,
    mouvement: 'VENTE' | 'DISTRIBUTION_SUBVENTIONNEE',
    mouvementId: string,
    factureUrl?: string | null,
  ): Promise<void> {
    if (factureUrl) return;
    const gravite = definirGravite(TypeAnomalie.MANQUE_PREUVE_FACTURE);
    const repo = manager.getRepository(AlerteAnomalie);
    await repo.save(repo.create({
      type_anomalie: TypeAnomalie.MANQUE_PREUVE_FACTURE,
      gravite: gravite.gravite as GraviteAlerte,
      niveau_gravite: gravite.niveau_gravite,
      couleur: gravite.couleur as CouleurAlerte,
      statut: StatutAlerte.OUVERTE,
      description: `Facture de paiement manquante pour le mouvement ${mouvement}.`,
      mouvement_id: mouvementId,
      mouvement_type: mouvement,
      metadata: {
        mouvement,
        mouvement_id: mouvementId,
        document_manquant: 'Facture de paiement',
        niveau_gravite: gravite.niveau_gravite,
        score_risque: gravite.score_risque,
        score_risque_minimum: gravite.score_risque_minimum,
      },
    }));
  }

  /**
   * Stocke les photos d'une vente prises sur le terrain et renvoie leurs URL
   * serveur (`/uploads/preuves/...`), à transmettre ensuite dans
   * `photos_urls` lors de l'enregistrement de la vente.
   */
  async persisterPhotosVente(
    fichiers: Express.Multer.File[],
  ): Promise<string[]> {
    await fs.mkdir(this.repertoireFactures, { recursive: true });
    const urls: string[] = [];
    for (const fichier of fichiers) {
      const type = fichier.mimetype.toLowerCase();
      const extension = type === 'image/png'
        ? '.png'
        : type === 'image/webp'
          ? '.webp'
          : '.jpg';
      const nom = `vente_photo_${Date.now()}_${randomUUID()}${extension}`;
      await fs.writeFile(path.join(this.repertoireFactures, nom), fichier.buffer);
      urls.push(`/uploads/preuves/${nom}`);
    }
    return urls;
  }

  private async persisterFacture(
    fichier: Express.Multer.File,
  ): Promise<{ url: string; chemin: string }> {
    const extension = fichier.mimetype.toLowerCase() === 'application/pdf'
      ? '.pdf'
      : fichier.mimetype.toLowerCase() === 'image/png'
        ? '.png'
        : fichier.mimetype.toLowerCase() === 'image/webp'
          ? '.webp'
          : '.jpg';
    await fs.mkdir(this.repertoireFactures, { recursive: true });
    const nom = `facture_vente_${Date.now()}_${randomUUID()}${extension}`;
    const chemin = path.join(this.repertoireFactures, nom);
    await fs.writeFile(chemin, fichier.buffer);
    const baseUrl = process.env.APP_URL || process.env.PUBLIC_BASE_URL || 'http://localhost:3000';
    return {
      chemin,
      url: `${baseUrl.replace(/\/+$/, '')}/uploads/preuves/${nom}`,
    };
  }

  private emettreEvenementVenteValidee(vente: Vente, produits: Produit[]): void {
    const statutVente = this.statutVentePourType(vente.type_vente);
    const payload = {
      venteId: vente.id,
      typeVente: vente.type_vente,
      statutVente,
      vendeurAgentId: vente.vendeur_agent_id,
      revendeurCreeId: vente.revendeur_cree_id ?? null,
      menageId: vente.menage_id ?? null,
      produitIds: produits.map((p) => p.id),
      montantTotal: Number(vente.montant_total),
      dateVente: vente.date_vente,
      latitude: vente.latitude,
      longitude: vente.longitude,
      region: vente.region ?? null,
    };
    this.eventEmitter.emit('vente.validee', payload);
    this.eventEmitter.emit('produit.statut_vente.actualise', {
      venteId: vente.id,
      typeVente: vente.type_vente,
      statutVente,
      produitIds: payload.produitIds,
    });

    const evenement =
      vente.type_vente === TypeVente.VENTE_REVENDEUR
        ? 'vente.revendeur.enregistree'
        : vente.type_vente === TypeVente.VENTE_MENAGE_REVENDEUR
          ? 'vente.par_revendeur.enregistree'
          : 'vente.finale.enregistree';
    this.eventEmitter.emit(evenement, payload);
    this.eventEmitter.emit('stock.mouvement', {
      mouvement_id: vente.id,
      type: 'sortie_vente',
      produit_ids: payload.produitIds,
      latitude: payload.latitude,
      longitude: payload.longitude,
      region: payload.region,
      date: payload.dateVente,
    });
  }

  private statutVentePourType(typeVente: TypeVente): StatutVenteProduit {
    const statuts: Record<TypeVente, StatutVenteProduit> = {
      [TypeVente.VENTE_REVENDEUR]: StatutVenteProduit.VENTE_A_REVENDEUR,
      [TypeVente.VENTE_MENAGE_AGENT]: StatutVenteProduit.VENTE_FINALE,
      [TypeVente.VENTE_MENAGE_REVENDEUR]:
        StatutVenteProduit.VENTE_FINALE_PAR_REVENDEUR,
    };
    return statuts[typeVente];
  }

  async listerVentes(typeVente?: TypeVente): Promise<Vente[]> {
    return this.venteRepository.find({
      where: typeVente ? { type_vente: typeVente } : undefined,
      relations: {
        produits: { produit: true },
        piecesPreuve: true,
        vendeurAgent: true,
        revendeurCree: true,
      },
      order: { date_vente: 'DESC' },
    });
  }

  /**
   * Canal 2 — Expose les ménages ayant statut_vente = 'NON_VALIDEE'
   * sans filtre ni exigence de bailleur, ministère ou projet.
   */
  /**
   * Tous les revendeurs enregistrés dans le système (rôle ou sous-rôle
   * REVENDEUR, même règle que la page admin « Revendeurs »), enrichis avec
   * leurs ventes à revendeur, pour que l'agent terrain puisse en sélectionner
   * un au lieu de le ressaisir.
   */
  async listerRevendeursExistants(): Promise<RevendeurExistant[]> {
    const utilisateurs = await this.dataSource
      .getRepository(User)
      .createQueryBuilder('user')
      .leftJoin('user.role', 'role')
      .where('role.name = :roleName', { roleName: RoleName.REVENDEUR })
      .orWhere('user.subRole = :subRole', { subRole: 'REVENDEUR' })
      .getMany();
    if (utilisateurs.length === 0) return [];

    const ventes = await this.venteRepository.find({
      where: {
        type_vente: TypeVente.VENTE_REVENDEUR,
        revendeur_cree_id: In(utilisateurs.map((u) => u.id)),
      },
      order: { date_vente: 'DESC' },
    });
    // Ventes triées par date décroissante : la première rencontrée est la plus récente.
    const ventesParRevendeur = new Map<string, { derniere: Vente; nombre: number }>();
    for (const vente of ventes) {
      if (!vente.revendeur_cree_id) continue;
      const existant = ventesParRevendeur.get(vente.revendeur_cree_id);
      if (existant) existant.nombre += 1;
      else ventesParRevendeur.set(vente.revendeur_cree_id, { derniere: vente, nombre: 1 });
    }

    return utilisateurs
      .filter((u) => u.isActive !== false && !u.isSuspended)
      .map((u) => {
        const infos = ventesParRevendeur.get(u.id);
        const derniere = infos?.derniere;
        return {
          id: u.id,
          nom:
            `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() ||
            derniere?.nom_acheteur?.trim() ||
            u.username,
          telephone:
            u.telephone || u.phoneNumber || derniere?.telephone_acheteur || '',
          adresse_village_fokontany:
            u.address || derniere?.adresse_village_fokontany || '',
          region: derniere?.region || u.regions?.[0] || '',
          nombre_ventes: infos?.nombre ?? 0,
          derniere_vente: derniere?.date_vente ?? null,
        };
      })
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  }

  async listerMenagesNonValides(): Promise<Beneficiaire[]> {
    return this.beneficiaireRepository
      .createQueryBuilder('menage')
      .where('menage.statut_vente = :statutVenteDisponible', {
        statutVenteDisponible: StatutVenteMenage.NON_VALIDEE,
      })
      .andWhere('menage.canal = :canalDisponible', {
        canalDisponible: CanalMenage.NON_DEFINI,
      })
      .andWhere('menage.distribution_id IS NULL')
      .orderBy('menage.date_creation', 'DESC')
      .getMany();
  }

  /**
   * Canal 1 — Vente à Revendeur (Agent terrain → Revendeur) :
   * Vérifie l'unicité du téléphone, génère un PIN aléatoire sécurisé stocké
   * uniquement sous forme de hash, crée le compte REVENDEUR à la validation
   * de la vente, et retourne le PIN généré une seule fois.
   */
  async creerVenteRevendeur(dto: CreateVenteRevendeurDto, agentId: string) {
    const telephone = dto.telephone_acheteur.trim();
    const produits = await this.resoudreProduits(
      dto.produit_ids,
      dto.numeros_serie,
    );
    // Sans produit, la vente ne peut être rattachée à aucune entreprise
    // (historique, acheteurs, revendeurs) : elle est refusée.
    if (produits.length === 0) {
      throw new BadRequestException(
        'Sélectionnez au moins un produit (identifiant ou numéro de série) pour enregistrer la vente.',
      );
    }
    const quantite = Math.max(1, produits.length);
    const montantTotal =
      typeof dto.montant_total === 'number'
        ? dto.montant_total
        : dto.prix_unitaire * quantite;
    const dateVente = dto.date_vente ? new Date(dto.date_vente) : new Date();

    const codePinEnClair = this.genererPinSecurise();
    const codePinHash = await this.passwordHasher.hash(codePinEnClair);
    const passwordHash = await this.passwordHasher.hash(randomUUID());

    const tx = await this.dataSource.transaction(async (manager) => {
      const userRepo = manager.getRepository(User);
      const roleRepo = manager.getRepository(Role);
      const venteRepo = manager.getRepository(Vente);
      const vpRepo = manager.getRepository(VenteProduit);
      const prodRepo = manager.getRepository(Produit);
      const qrRepo = manager.getRepository(CodeQR);
      const preuveRepo = manager.getRepository(PiecePreuve);

      let revendeur: User | null = null;
      if (dto.revendeur_id) {
        // Revendeur sélectionné dans la liste des revendeurs existants.
        revendeur = await userRepo.findOne({
          where: { id: dto.revendeur_id },
          relations: { role: true },
        });
        const estRevendeur =
          revendeur?.subRole?.toUpperCase() === 'REVENDEUR' ||
          revendeur?.role?.name?.toUpperCase() === RoleName.REVENDEUR;
        if (!revendeur || !estRevendeur) {
          throw new BadRequestException(
            'Le revendeur sélectionné est introuvable.',
          );
        }
      } else {
        revendeur = await userRepo.findOne({
          where: [{ telephone }, { phoneNumber: telephone }],
        });
      }
      let compteCree = false;

      if (!revendeur) {
        const role =
          (await roleRepo.findOne({ where: { name: RoleName.REVENDEUR } })) ||
          (await roleRepo.findOne({ where: { name: RoleName.AGENT_TERRAIN } }));

        if (!role) {
          throw new BadRequestException(
            'Aucun rôle REVENDEUR ou AGENT_TERRAIN configuré en base.',
          );
        }

        const digits = telephone.replace(/\D/g, '') || randomUUID().slice(0, 8);
        const username = `revendeur_${digits}_${randomUUID().slice(0, 4)}`;
        const nameParts = dto.nom_acheteur.trim().split(/\s+/);
        const firstName = nameParts[0] || 'Revendeur';
        const lastName = nameParts.slice(1).join(' ') || firstName;

        revendeur = await userRepo.save(
          userRepo.create({
            username,
            email: `${username}@phaos.local`,
            passwordHash,
            firstName,
            lastName,
            phoneNumber: telephone,
            telephone,
            code_pin_hash: codePinHash,
            address: dto.adresse_village_fokontany.trim(),
            roleId: role.id,
            subRole: 'REVENDEUR',
            isActive: true,
            isSuspended: false,
          }),
        );
        compteCree = true;
      }

      const vente = await venteRepo.save(
        venteRepo.create({
          type_vente: TypeVente.VENTE_REVENDEUR,
          vendeur_agent_id: agentId,
          revendeur_cree_id: revendeur.id,
          menage_id: null,
          qr_code_foyer: null,
          nom_acheteur: dto.nom_acheteur.trim(),
          telephone_acheteur: telephone,
          adresse_village_fokontany: dto.adresse_village_fokontany.trim(),
          taille_menage: null,
          prix_unitaire: dto.prix_unitaire.toFixed(2),
          montant_total: montantTotal.toFixed(2),
          moyen_paiement: dto.moyen_paiement ?? MoyenPaiementVente.ESPECES,
          statut_paiement: StatutPaiementVente.PAYE,
          latitude: dto.latitude,
          longitude: dto.longitude,
          region: dto.region.trim(),
          date_vente: dateVente,
          facture_paiement_url: dto.facture_paiement_url || null,
        }),
      );
      await this.enregistrerManqueFacture(
        manager,
        'VENTE',
        vente.id,
        vente.facture_paiement_url,
      );

      for (const produit of produits) {
        await vpRepo.save(
          vpRepo.create({
            vente_id: vente.id,
            produit_id: produit.id,
            code_qr_id: produit.code_qr_id ?? null,
            numero_serie: produit.numero_serie,
            quantite: 1,
            prix_unitaire: dto.prix_unitaire.toFixed(2),
          }),
        );
        produit.statut_stock = StatutStock.DISTRIBUE;
        produit.statut_vente = StatutVenteProduit.VENTE_A_REVENDEUR;
        await prodRepo.save(produit);
        if (produit.code_qr_id) {
          await qrRepo.update(
            { id: produit.code_qr_id },
            { statut: StatutCodeQr.DISTRIBUE },
          );
        }
      }

      for (const url of dto.photos_urls ?? []) {
        await preuveRepo.save(
          preuveRepo.create({
            type_source: TypeSourcePiecePreuve.VENTE,
            vente_id: vente.id,
            source_type: 'vente',
            source_id: vente.id,
            url_fichier: url,
            type_mime: 'image/jpeg',
            date_capture: dateVente,
          }),
        );
      }

      return { vente, revendeur, compteCree };
    });

    this.emettreEvenementVenteValidee(tx.vente, produits);
    const dolibarrSynchronise = await this.synchroniserVersDolibarr(
      tx.vente,
      produits,
    );

    return {
      vente: tx.vente,
      revendeur_cree_id: tx.revendeur.id,
      compte_cree: tx.compteCree,
      identifiant_telephone: telephone,
      code_pin_genere: tx.compteCree ? codePinEnClair : undefined,
      dolibarr_synchronise: dolibarrSynchronise,
    };
  }

  /**
   * Canal 2 — Vente à un Ménage par l'Agent terrain :
   * Valide la vente pour un ménage dont statut_vente = 'NON_VALIDEE',
   * bascule le ménage à 'VALIDEE', marque payé et synchronise Dolibarr.
   */
  async creerVenteMenageAgent(
    dto: CreateVenteMenageAgentDto,
    agentId: string,
    facturePaiement?: Express.Multer.File,
  ) {
    const produits = await this.resoudreProduits(
      dto.produit_ids,
      dto.numeros_serie,
      dto.qr_code_foyer,
    );
    if (produits.length === 0) {
      throw new BadRequestException(
        dto.qr_code_foyer?.trim()
          ? `Aucun produit ne correspond au QR code / numéro de série "${dto.qr_code_foyer.trim()}". Vérifiez le code scanné.`
          : 'Sélectionnez ou scannez le produit vendu pour enregistrer la vente.',
      );
    }
    const quantite = Math.max(1, produits.length);
    const montantTotal =
      typeof dto.montant_total === 'number'
        ? dto.montant_total
        : dto.prix_unitaire * quantite;
    const dateVente = dto.date_vente ? new Date(dto.date_vente) : new Date();

    const factureStockee = facturePaiement?.buffer?.length
      ? await this.persisterFacture(facturePaiement)
      : undefined;
    const factureUrl = factureStockee?.url || dto.facture_paiement_url || null;
    let tx: { vente: Vente; menage: Beneficiaire };
    try {
      tx = await this.dataSource.transaction(async (manager) => {
      const menageRepo = manager.getRepository(Beneficiaire);
      const venteRepo = manager.getRepository(Vente);
      const vpRepo = manager.getRepository(VenteProduit);
      const prodRepo = manager.getRepository(Produit);
      const qrRepo = manager.getRepository(CodeQR);
      const preuveRepo = manager.getRepository(PiecePreuve);

      const menage = await menageRepo.findOne({ where: { id: dto.menage_id } });
      if (!menage) {
        throw new NotFoundException(`Ménage "${dto.menage_id}" introuvable.`);
      }
      const region =
        dto.region?.trim() || menage.faritra?.trim() || menage.region?.trim();
      if (!region) {
        throw new BadRequestException(
          'La région du ménage est requise pour enregistrer la vente.',
        );
      }
      if (menage.statut_vente === StatutVenteMenage.VALIDEE) {
        throw new BadRequestException(
          'Ce ménage a déjà une vente validée.',
        );
      }

      const nomAcheteur =
        menage.nom_chef_menage ||
        menage.anarana_sy_fanampiny_loham_pianakaviana ||
        menage.nom ||
        'Ménage';
      const telephoneAcheteur =
        menage.telephone || menage.laharana_telefaonina || 'N/A';
      const adresse =
        menage.fokontany ||
        menage.village ||
        menage.adresse ||
        menage.adiresy_mazava ||
        'N/A';
      const tailleMenage =
        menage.nombre_personnes ?? menage.isan_ny_ao_an_trano ?? null;

      const vente = await venteRepo.save(
        venteRepo.create({
          type_vente: TypeVente.VENTE_MENAGE_AGENT,
          vendeur_agent_id: agentId,
          revendeur_cree_id: null,
          menage_id: menage.id,
          qr_code_foyer: dto.qr_code_foyer?.trim() || null,
          nom_acheteur: nomAcheteur,
          telephone_acheteur: telephoneAcheteur,
          adresse_village_fokontany: adresse,
          taille_menage: tailleMenage,
          prix_unitaire: dto.prix_unitaire.toFixed(2),
          montant_total: montantTotal.toFixed(2),
          moyen_paiement: dto.moyen_paiement ?? MoyenPaiementVente.ESPECES,
          statut_paiement: StatutPaiementVente.PAYE,
          latitude: dto.latitude,
          longitude: dto.longitude,
          region,
          date_vente: dateVente,
          facture_paiement_url: factureUrl,
        }),
      );
      await this.enregistrerManqueFacture(
        manager,
        'VENTE',
        vente.id,
        vente.facture_paiement_url,
      );

      menage.statut_vente = StatutVenteMenage.VALIDEE;
      menage.statut_achat = StatutAchatMenage.VALIDEE;
      menage.statut_validation = StatutValidationMenage.VALIDEE;
      menage.type_operation = TypeOperationMenage.VENTE;
      menage.canal = CanalMenage.VENTE;
      menage.achat_validee = true;
      menage.latitude = dto.latitude;
      menage.longitude = dto.longitude;
      menage.region = region;
      await menageRepo.save(menage);

      for (const produit of produits) {
        await vpRepo.save(
          vpRepo.create({
            vente_id: vente.id,
            produit_id: produit.id,
            code_qr_id: produit.code_qr_id ?? null,
            numero_serie: produit.numero_serie,
            quantite: 1,
            prix_unitaire: dto.prix_unitaire.toFixed(2),
          }),
        );
        produit.statut_stock = StatutStock.DISTRIBUE;
        produit.statut_vente = StatutVenteProduit.VENTE_FINALE;
        await prodRepo.save(produit);
        if (produit.code_qr_id) {
          await qrRepo.update(
            { id: produit.code_qr_id },
            { statut: StatutCodeQr.DISTRIBUE },
          );
        }
      }

      for (const url of dto.photos_urls ?? []) {
        await preuveRepo.save(
          preuveRepo.create({
            type_source: TypeSourcePiecePreuve.VENTE,
            vente_id: vente.id,
            source_type: 'vente',
            source_id: vente.id,
            url_fichier: url,
            type_mime: 'image/jpeg',
            date_capture: dateVente,
          }),
        );
      }

        return { vente, menage };
      });
    } catch (error) {
      if (factureStockee) {
        try {
          await fs.rm(factureStockee.chemin, { force: true });
        } catch (cleanupError) {
          this.logger.warn(
            `Impossible de supprimer la facture temporaire ${factureStockee.chemin}: ${
              cleanupError instanceof Error ? cleanupError.message : String(cleanupError)
            }`,
          );
        }
      }
      throw error;
    }

    this.emettreEvenementVenteValidee(tx.vente, produits);
    const dolibarrSynchronise = await this.synchroniserVersDolibarr(
      tx.vente,
      produits,
    );

    return {
      vente: tx.vente,
      menage: tx.menage,
      dolibarr_synchronise: dolibarrSynchronise,
    };
  }

  /**
   * Canal 3 — Vente à un Client final (Ménage) par le Revendeur :
   * Enregistre QR code du foyer, informations acheteur, GPS, paiement payé,
   * produits vendus et synchronise Dolibarr.
   */
  async creerVenteMenageRevendeur(
    dto: CreateVenteMenageRevendeurDto,
    revendeurId: string,
  ) {
    const produits = await this.resoudreProduits(
      dto.produit_ids,
      dto.numeros_serie,
      dto.qr_code_foyer,
      revendeurId,
    );
    if (produits.length === 0) {
      // Sans produit, la vente n'est rattachée à aucune entreprise : elle
      // resterait invisible (cartographie, rapports) et le produit ne
      // passerait jamais au statut « vente finale par revendeur ».
      throw new BadRequestException(
        `Aucun produit ne correspond au QR code / numéro de série "${dto.qr_code_foyer.trim()}". Vérifiez le code scanné.`,
      );
    }
    const quantite = Math.max(1, produits.length);
    const montantTotal =
      typeof dto.montant_total === 'number'
        ? dto.montant_total
        : dto.prix_unitaire * quantite;
    const dateVente = dto.date_vente ? new Date(dto.date_vente) : new Date();

    const resultat = await this.dataSource.transaction(async (manager) => {
      const venteRepo = manager.getRepository(Vente);
      const vpRepo = manager.getRepository(VenteProduit);
      const prodRepo = manager.getRepository(Produit);
      const qrRepo = manager.getRepository(CodeQR);
      const preuveRepo = manager.getRepository(PiecePreuve);

      const savedVente = await venteRepo.save(
        venteRepo.create({
          type_vente: TypeVente.VENTE_MENAGE_REVENDEUR,
          vendeur_agent_id: revendeurId,
          revendeur_cree_id: null,
          menage_id: null,
          qr_code_foyer: dto.qr_code_foyer.trim(),
          nom_acheteur: dto.nom_acheteur.trim(),
          telephone_acheteur: dto.telephone_acheteur.trim(),
          adresse_village_fokontany: dto.adresse_village_fokontany.trim(),
          taille_menage: dto.taille_menage ?? null,
          prix_unitaire: dto.prix_unitaire.toFixed(2),
          montant_total: montantTotal.toFixed(2),
          moyen_paiement: dto.moyen_paiement ?? MoyenPaiementVente.ESPECES,
          statut_paiement: StatutPaiementVente.PAYE,
          latitude: dto.latitude,
          longitude: dto.longitude,
          region: dto.region.trim(),
          date_vente: dateVente,
          facture_paiement_url: dto.facture_paiement_url || null,
        }),
      );
      await this.enregistrerManqueFacture(
        manager,
        'VENTE',
        savedVente.id,
        savedVente.facture_paiement_url,
      );

      const produitsVendus: Produit[] = [];
      for (const produit of [...produits].sort((a, b) =>
        a.id.localeCompare(b.id),
      )) {
        const produitVerrouille = await prodRepo.findOne({
          where: { id: produit.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (
          !produitVerrouille ||
          produitVerrouille.statut_vente !== StatutVenteProduit.VENTE_A_REVENDEUR
        ) {
          throw new BadRequestException(
            `Le produit "${produit.numero_serie}" n'est plus disponible pour ce revendeur.`,
          );
        }

        const venteInitiale = await vpRepo
          .createQueryBuilder('venteProduit')
          .innerJoinAndSelect('venteProduit.vente', 'vente')
          .where('venteProduit.produit_id = :produitId', {
            produitId: produitVerrouille.id,
          })
          .orderBy('vente.date_creation', 'DESC')
          .addOrderBy('vente.date_vente', 'DESC')
          .getOne();
        if (
          !venteInitiale ||
          venteInitiale.vente?.type_vente !== TypeVente.VENTE_REVENDEUR ||
          venteInitiale.vente?.revendeur_cree_id !== revendeurId
        ) {
          throw new BadRequestException(
            `Le produit "${produit.numero_serie}" n'a pas été cédé à ce revendeur.`,
          );
        }

        await vpRepo.save(
          vpRepo.create({
            vente_id: savedVente.id,
            produit_id: produitVerrouille.id,
            code_qr_id: produitVerrouille.code_qr_id ?? null,
            numero_serie: produitVerrouille.numero_serie,
            quantite: 1,
            prix_unitaire: dto.prix_unitaire.toFixed(2),
          }),
        );
        produitVerrouille.statut_stock = StatutStock.DISTRIBUE;
        produitVerrouille.statut_vente =
          StatutVenteProduit.VENTE_FINALE_PAR_REVENDEUR;
        await prodRepo.save(produitVerrouille);
        if (produitVerrouille.code_qr_id) {
          await qrRepo.update(
            { id: produitVerrouille.code_qr_id },
            { statut: StatutCodeQr.DISTRIBUE },
          );
        }
        produitsVendus.push(produitVerrouille);
      }

      for (const url of dto.photos_urls ?? []) {
        await preuveRepo.save(
          preuveRepo.create({
            type_source: TypeSourcePiecePreuve.VENTE,
            vente_id: savedVente.id,
            source_type: 'vente',
            source_id: savedVente.id,
            url_fichier: url,
            type_mime: 'image/jpeg',
            date_capture: dateVente,
          }),
        );
      }

      return { vente: savedVente, produits: produitsVendus };
    });

    this.emettreEvenementVenteValidee(resultat.vente, resultat.produits);
    const dolibarrSynchronise = await this.synchroniserVersDolibarr(
      resultat.vente,
      resultat.produits,
    );

    return {
      vente: resultat.vente,
      dolibarr_synchronise: dolibarrSynchronise,
    };
  }
}
