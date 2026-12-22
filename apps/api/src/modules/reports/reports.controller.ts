import {
  Controller,
  Get,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleName } from '../../common/enums';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { User } from '../identity/users/entities/user.entity';
import {
  UnifiedReportExportDto,
  UnifiedReportFilterDto,
} from './dto/unified-report-filter.dto';
import { SuperadminReportService } from './superadmin-report.service';
import { UnifiedReportService } from './unified-report.service';

@Controller('api/v1/reports')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportsController {
  constructor(
    private readonly superadminReportService: SuperadminReportService,
    private readonly unifiedReportService: UnifiedReportService,
  ) {}

  @Get('unified')
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.MINISTERE,
  )
  async obtenirRapportUnifie(
    @Query() filtres: UnifiedReportFilterDto,
    @CurrentUser() utilisateur: User,
  ) {
    return {
      success: true,
      data: await this.unifiedReportService.obtenirRapport(
        filtres,
        utilisateur,
      ),
    };
  }

  @Get('unified/export')
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.MINISTERE,
  )
  async exporterRapportUnifie(
    @Query() parametres: UnifiedReportExportDto,
    @CurrentUser() utilisateur: User,
    @Res() res: Response,
  ) {
    // Le format ne fait pas partie des filtres du rapport.
    const { format, ...filtres } = parametres;
    const rapport = await this.unifiedReportService.obtenirRapport(
      filtres,
      utilisateur,
    );
    const fichier = await this.unifiedReportService.exporter(rapport, format);
    res.setHeader('Content-Type', fichier.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${fichier.filename}"`,
    );
    res.send(fichier.buffer);
  }

  @Get('superadmin/objectifs-distribution')
  @Roles(RoleName.SUPERADMIN)
  async obtenirObjectifsDistribution(
    @Res({ passthrough: true }) res: Response,
    @Query('includeCompleted') includeCompleted?: string,
    @Query('statut') statut?: 'vert' | 'orange' | 'rouge',
    @Query('projet_id') projetId?: string,
    @Query('region') region?: string,
    @Query('format') format?: 'json' | 'csv',
  ) {
    const rapport =
      await this.superadminReportService.obtenirObjectifsDistribution({
        includeCompleted: includeCompleted === 'true',
        statut,
        projet_id: projetId,
        region,
      });

    if (format === 'csv') {
      const csv = this.superadminReportService.genererCsvObjectifs(
        rapport.items,
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="objectifs-distribution-regions.csv"',
      );
      return csv;
    }

    return {
      success: true,
      data: rapport,
    };
  }
}
