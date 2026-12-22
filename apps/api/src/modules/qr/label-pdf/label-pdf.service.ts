import { Injectable, Logger } from '@nestjs/common';
import PDFDocument from 'pdfkit';

/**
 * Données d'une vignette étiquette à imprimer.
 */
export interface EtiquettePdfItem {
  numero_serie: string;
  modele: string;
  reference_lot?: string;
  qr_code_buffer: Buffer;
}

/**
 * Options de configuration du document PDF de planche d'étiquettes.
 */
export interface OptionsPlanchePdf {
  lotId?: string;
  titre?: string;
}

/**
 * Service de génération de planches d'étiquettes PDF prêtes pour l'impression (Tâche 3.4).
 *
 * Spécifications :
 * - Format standard A4 (210 mm x 297 mm = 595.28 pt x 841.89 pt).
 * - Grille d'étiquettes 3 colonnes x 8 lignes (24 étiquettes par page).
 * - Repères de découpe / massicotage pour l'atelier.
 * - Sur chaque étiquette : QR Code HD, N° de série lisible en clair, modèle,
 *   référence de lot et logo / nom officiel du programme PHAOS TRACE.
 * - Gestion automatique de la pagination.
 */
@Injectable()
export class LabelPdfService {
  private readonly logger = new Logger(LabelPdfService.name);

  // Dimensions standard A4 en points (72 points / pouce)
  private readonly PAGE_WIDTH = 595.28;
  private readonly PAGE_HEIGHT = 841.89;

  // Grille 3x8 = 24 vignettes par page
  private readonly COLS = 3;
  private readonly ROWS = 8;
  private readonly LABELS_PER_PAGE = 24;

  // Marges de page
  private readonly MARGIN_LEFT = 15;
  private readonly MARGIN_TOP = 20;

  // Dimensions d'une vignette étiquette
  private readonly LABEL_WIDTH = 184;
  private readonly LABEL_HEIGHT = 96;

  // Espacements inter-étiquettes
  private readonly GAP_X = 7;
  private readonly GAP_Y = 5;

  /**
   * Génère le flux binaire PDF A4 de la planche d'étiquettes.
   *
   * @param items Liste des vignettes à positionner sur la planche.
   * @param options Options d'export (lotId, titre).
   * @returns Buffer binaire du document PDF A4.
   */
  async genererPlancheEtiquettes(
    items: EtiquettePdfItem[],
    options?: OptionsPlanchePdf,
  ): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margin: 0,
          autoFirstPage: false,
          info: {
            Title: options?.titre || `Planche Étiquettes PHAOS - Lot ${options?.lotId || 'N/A'}`,
            Author: 'PHAOS TRACE',
            Subject: 'Planche d\'étiquettes avec QR Code HD pour traçabilité',
            Keywords: 'PHAOS, QR Code, Étiquettes, Traçabilité, A4',
            CreationDate: new Date(),
          },
        });

        const buffers: Buffer[] = [];
        doc.on('data', (chunk: Buffer) => buffers.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', (err: Error) => reject(err));

        if (items.length === 0) {
          doc.addPage({ size: 'A4', margin: 20 });
          doc
            .fontSize(14)
            .fillColor('#111827')
            .text('Aucune étiquette à afficher pour ce lot.', 50, 100);
          doc.end();
          return;
        }

        const totalPages = Math.ceil(items.length / this.LABELS_PER_PAGE);

        for (let pageIndex = 0; pageIndex < totalPages; pageIndex++) {
          doc.addPage({ size: 'A4', margin: 0 });

          const startIndex = pageIndex * this.LABELS_PER_PAGE;
          const endIndex = Math.min(startIndex + this.LABELS_PER_PAGE, items.length);
          const pageItems = items.slice(startIndex, endIndex);

          // 1. Dessiner les vignettes de la page
          pageItems.forEach((item, indexOnPage) => {
            const col = indexOnPage % this.COLS;
            const row = Math.floor(indexOnPage / this.COLS);

            const x = this.MARGIN_LEFT + col * (this.LABEL_WIDTH + this.GAP_X);
            const y = this.MARGIN_TOP + row * (this.LABEL_HEIGHT + this.GAP_Y);

            this.dessinerEtiquette(doc, item, x, y);
          });

          // 2. Dessiner les repères de découpe et de massicotage
          this.dessinerReperesDecoupe(doc);
        }

        doc.end();
      } catch (error) {
        this.logger.error(`Erreur génération planche PDF: ${error}`);
        reject(error);
      }
    });
  }

  /**
   * Dessine une vignette étiquette individuelle avec bordures, logo, QR code et textes.
   */
  private dessinerEtiquette(
    doc: PDFKit.PDFDocument,
    item: EtiquettePdfItem,
    x: number,
    y: number,
  ): void {
    const w = this.LABEL_WIDTH;
    const h = this.LABEL_HEIGHT;

    // Fond blanc et contour fin
    doc
      .save()
      .roundedRect(x, y, w, h, 2)
      .fillAndStroke('#FFFFFF', '#E5E7EB')
      .lineWidth(0.5)
      .restore();

    // En-tête : Logo / Titre du programme PHAOS
    doc.save();

    // Badge emblème PHAOS
    doc
      .circle(x + 11, y + 10, 4.5)
      .fillColor('#0F766E')
      .fill();

    doc
      .font('Helvetica-Bold')
      .fontSize(6)
      .fillColor('#FFFFFF')
      .text('P', x + 9.5, y + 7.5);

    // Nom du programme
    doc
      .font('Helvetica-Bold')
      .fontSize(6.5)
      .fillColor('#0F766E')
      .text('PHAOS TRACE', x + 19, y + 7.5);

    // Mention de certification officielle
    doc
      .font('Helvetica-Bold')
      .fontSize(5)
      .fillColor('#6B7280')
      .text('TRAÇABILITÉ CERTIFIÉE', x + 85, y + 8, {
        width: w - 90,
        align: 'right',
      });

    // Filet de séparation sous l'en-tête
    doc
      .moveTo(x + 5, y + 17)
      .lineTo(x + w - 5, y + 17)
      .strokeColor('#E5E7EB')
      .lineWidth(0.5)
      .stroke();

    doc.restore();

    // QR Code Haute Définition
    if (item.qr_code_buffer && item.qr_code_buffer.length > 0) {
      try {
        const qrSize = 64;
        const qrX = x + 6;
        const qrY = y + 22;

        doc
          .rect(qrX - 1, qrY - 1, qrSize + 2, qrSize + 2)
          .strokeColor('#E5E7EB')
          .lineWidth(0.5)
          .stroke();

        doc.image(item.qr_code_buffer, qrX, qrY, {
          fit: [qrSize, qrSize],
          align: 'center',
          valign: 'center',
        });
      } catch (err) {
        this.logger.warn(`Impossible d'insérer l'image QR pour ${item.numero_serie}: ${err}`);
      }
    }

    // Informations textuelles en clair
    const textX = x + 76;
    const textWidth = w - 82;

    doc.save();

    // Numéro de série bien lisible à l'œil nu
    doc
      .font('Helvetica')
      .fontSize(4.5)
      .fillColor('#9CA3AF')
      .text('N° DE SÉRIE', textX, y + 21);

    doc
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor('#111827')
      .text(item.numero_serie, textX, y + 28, {
        width: textWidth,
        lineBreak: false,
        ellipsis: true,
      });

    // Modèle
    doc
      .font('Helvetica')
      .fontSize(4.5)
      .fillColor('#9CA3AF')
      .text('MODÈLE', textX, y + 40);

    doc
      .font('Helvetica-Bold')
      .fontSize(6)
      .fillColor('#1F2937')
      .text(item.modele || 'Foyer Amélioré', textX, y + 46, {
        width: textWidth,
        lineBreak: false,
        ellipsis: true,
      });

    // Référence de lot (si renseignée)
    if (item.reference_lot) {
      doc
        .font('Helvetica')
        .fontSize(4.5)
        .fillColor('#9CA3AF')
        .text('LOT', textX, y + 57);

      doc
        .font('Helvetica')
        .fontSize(5.5)
        .fillColor('#374151')
        .text(item.reference_lot, textX, y + 63, {
          width: textWidth,
          lineBreak: false,
          ellipsis: true,
        });
    }

    // Mention de sécurité / instruction
    doc
      .font('Helvetica-Oblique')
      .fontSize(4)
      .fillColor('#6B7280')
      .text('Ne pas détacher • Scannez à la remise', textX, y + 78, {
        width: textWidth,
        align: 'left',
      });

    doc.restore();
  }

  /**
   * Dessine les repères de massicotage / découpe pour l'imprimerie et l'atelier.
   */
  private dessinerReperesDecoupe(doc: PDFKit.PDFDocument): void {
    const markLength = 5;

    doc.save();
    doc.strokeColor('#9CA3AF').lineWidth(0.5);

    // Repères verticaux
    for (let c = 0; c <= this.COLS; c++) {
      const x =
        c === 0
          ? this.MARGIN_LEFT
          : this.MARGIN_LEFT + c * this.LABEL_WIDTH + (c - 1) * this.GAP_X;

      // En haut de page
      doc
        .moveTo(x, this.MARGIN_TOP - markLength - 2)
        .lineTo(x, this.MARGIN_TOP - 2)
        .stroke();

      // En bas de page
      const bottomY =
        this.MARGIN_TOP + this.ROWS * this.LABEL_HEIGHT + (this.ROWS - 1) * this.GAP_Y;

      doc
        .moveTo(x, bottomY + 2)
        .lineTo(x, bottomY + markLength + 2)
        .stroke();
    }

    // Repères horizontaux
    for (let r = 0; r <= this.ROWS; r++) {
      const y =
        r === 0
          ? this.MARGIN_TOP
          : this.MARGIN_TOP + r * this.LABEL_HEIGHT + (r - 1) * this.GAP_Y;

      // À gauche de page
      doc
        .moveTo(this.MARGIN_LEFT - markLength - 2, y)
        .lineTo(this.MARGIN_LEFT - 2, y)
        .stroke();

      // À droite de page
      const rightX =
        this.MARGIN_LEFT + this.COLS * this.LABEL_WIDTH + (this.COLS - 1) * this.GAP_X;

      doc
        .moveTo(rightX + 2, y)
        .lineTo(rightX + markLength + 2, y)
        .stroke();
    }

    doc.restore();
  }
}
