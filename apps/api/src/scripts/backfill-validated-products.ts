import { randomUUID } from 'crypto';
import { StatutLotImport } from '../modules/imports/entities/lot-import.entity';
import {
  Produit,
  StatutConformite,
  StatutStock,
} from '../modules/products/entities/produit.entity';
import { CodeQR, StatutCodeQr } from '../modules/qr/entities/code-qr.entity';
import { QrCodeGeneratorService } from '../modules/qr/qr-code-generator.service';
import { QrStorageService } from '../modules/qr/qr-storage/qr-storage.service';
import AppDataSource from '../database/data-source';

interface ProduitARetablir {
  produit: Produit;
  qrExistant?: CodeQR;
  nouveauQr?: {
    code: string;
    urlImage: string;
  };
}

async function main(): Promise<void> {
  if (process.env.CONFIRM_VALIDATED_PRODUCT_BACKFILL !== 'true') {
    throw new Error(
      'Définissez CONFIRM_VALIDATED_PRODUCT_BACKFILL=true après avoir vérifié la base ciblée.',
    );
  }
  if (
    !process.env.POSTGRES_HOST ||
    !process.env.POSTGRES_DB ||
    !process.env.POSTGRES_USER
  ) {
    throw new Error(
      'Configurez explicitement POSTGRES_HOST, POSTGRES_DB et POSTGRES_USER avant le rattrapage.',
    );
  }

  await AppDataSource.initialize();
  const stockageQr = new QrStorageService();
  const generateurQr = new QrCodeGeneratorService();
  const produitsRepository = AppDataSource.getRepository(Produit);
  const qrRepository = AppDataSource.getRepository(CodeQR);

  try {
    const produits = await produitsRepository
      .createQueryBuilder('produit')
      .leftJoinAndSelect('produit.codeQr', 'codeQr')
      .leftJoin('produit.lotImport', 'lotImport')
      .where(
        `(produit.statut_conformite IN (:...statutsConformes)
          OR lotImport.statut = :lotValide
          OR EXISTS (
            SELECT 1
            FROM codes_qr qr_genere
            WHERE qr_genere.produit_id = produit.id
              AND qr_genere.statut IN (:...statutsQrActivables)
          ))`,
        {
          statutsConformes: [
            StatutConformite.CONFORME,
            StatutConformite.VALIDE,
          ],
          lotValide: StatutLotImport.VALIDE,
          statutsQrActivables: [StatutCodeQr.NON_ATTRIBUE, StatutCodeQr.ACTIVE],
        },
      )
      .andWhere('produit.statut_conformite NOT IN (:...statutsNonConformes)', {
        statutsNonConformes: [
          StatutConformite.NON_CONFORME,
          StatutConformite.NON_CONFORME_MINEUR,
          StatutConformite.NON_CONFORME_MAJEUR,
        ],
      })
      .andWhere('produit.statut_stock IN (:...statutsStock)', {
        statutsStock: [StatutStock.EN_ATTENTE, StatutStock.EN_STOCK],
      })
      .getMany();

    if (produits.length === 0) {
      console.log('Aucun produit validé à régulariser.');
      return;
    }

    const idsProduits = produits.map((produit) => produit.id);
    const idsQrActuels = produits
      .map((produit) => produit.code_qr_id)
      .filter((id): id is string => Boolean(id));
    const qrQuery = qrRepository
      .createQueryBuilder('qr')
      .where('qr.produit_id IN (:...idsProduits)', { idsProduits });
    if (idsQrActuels.length > 0) {
      qrQuery.orWhere('qr.id IN (:...idsQrActuels)', { idsQrActuels });
    }
    const qrsExistants = await qrQuery
      .orderBy('qr.date_generation', 'DESC')
      .getMany();

    const produitsARetablir: ProduitARetablir[] = [];
    const imagesQrCreees: string[] = [];
    let produitsIgnores = 0;
    try {
      for (const produit of produits) {
        const qrsProduit = qrsExistants.filter(
          (qr) => qr.produit_id === produit.id || qr.id === produit.code_qr_id,
        );
        const qrActuel =
          produit.codeQr &&
          (!produit.codeQr.produit_id ||
            produit.codeQr.produit_id === produit.id) &&
          (produit.codeQr.statut === StatutCodeQr.NON_ATTRIBUE ||
            produit.codeQr.statut === StatutCodeQr.ACTIVE)
            ? produit.codeQr
            : qrsProduit.find(
                (qr) =>
                  (!qr.produit_id || qr.produit_id === produit.id) &&
                  (qr.statut === StatutCodeQr.NON_ATTRIBUE ||
                    qr.statut === StatutCodeQr.ACTIVE),
              );

        if (qrActuel) {
          produitsARetablir.push({ produit, qrExistant: qrActuel });
          continue;
        }
        if (qrsProduit.length > 0) {
          produitsIgnores += 1;
          continue;
        }

        const resultatQr = await generateurQr.genererQrCodeComplet(
          produit.numero_serie,
        );
        const code = `QR-${produit.numero_serie
          .replace(/[^A-Za-z0-9]/g, '')
          .slice(0, 40)}-${randomUUID()}`;
        const urlImage = await stockageQr.sauvegarderImage(
          resultatQr.png_buffer,
          code,
        );
        imagesQrCreees.push(code);
        produitsARetablir.push({ produit, nouveauQr: { code, urlImage } });
      }
    } catch (error) {
      await Promise.all(
        imagesQrCreees.map((code) => stockageQr.supprimerImage(code)),
      );
      throw error;
    }

    const dateActivation = new Date();
    try {
      await AppDataSource.transaction(async (manager) => {
        const produitRepo = manager.getRepository(Produit);
        const codeQrRepo = manager.getRepository(CodeQR);

        for (const element of produitsARetablir) {
          let qrId: string;
          if (element.qrExistant) {
            qrId = element.qrExistant.id;
            await codeQrRepo.update(
              { id: qrId },
              {
                statut: StatutCodeQr.ACTIVE,
                date_activation:
                  element.qrExistant.date_activation ?? dateActivation,
                produit_id: element.produit.id,
              },
            );
          } else if (element.nouveauQr) {
            const qr = await codeQrRepo.save(
              codeQrRepo.create({
                code: element.nouveauQr.code,
                url_image: element.nouveauQr.urlImage,
                statut: StatutCodeQr.ACTIVE,
                date_generation: dateActivation,
                date_activation: dateActivation,
                produit_id: element.produit.id,
              }),
            );
            qrId = qr.id;
          } else {
            throw new Error(
              `État de régularisation invalide pour ${element.produit.numero_serie}.`,
            );
          }

          await produitRepo.update(
            { id: element.produit.id },
            {
              code_qr_id: qrId,
              statut_stock: StatutStock.EN_STOCK,
              statut_conformite: StatutConformite.VALIDE,
            },
          );
        }
      });
    } catch (error) {
      await Promise.all(
        imagesQrCreees.map((code) => stockageQr.supprimerImage(code)),
      );
      throw error;
    }

    console.log(
      `Régularisation terminée : ${produitsARetablir.length} produit(s) en stock avec QR actif; ${produitsIgnores} produit(s) ignoré(s) car leur QR est bloqué, réservé ou déjà distribué.`,
    );
  } finally {
    await AppDataSource.destroy();
  }
}

void main().catch((error: unknown) => {
  const message =
    error instanceof Error
      ? error.message
      : 'Erreur inconnue de régularisation.';
  console.error(`Échec du rattrapage des produits validés : ${message}`);
  process.exitCode = 1;
});
