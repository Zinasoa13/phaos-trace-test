import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleName } from '../../common/enums';
import { ProductsService } from './products.service';
import { ProductHistoryService } from './product-history.service';
import { CartographieQueryDto } from './dto/cartographie-query.dto';
import { RequireActiveSubscription } from '../../common/decorators/require-active-subscription.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../identity/users/entities/user.entity';
import { AspectsTechniquesProduit } from './entities/produit.entity';

@RequireActiveSubscription()
@Controller('api/v1/products')
export class ProductsController {
  constructor(
    private readonly productsService: ProductsService,
    private readonly productHistoryService: ProductHistoryService,
  ) {}

  @Get()
  lister(
    @CurrentUser() user: User,
    @Query('disponibleUniquement') disponibleUniquement?: string,
  ) {
    return this.productsService.listerTous(
      user,
      disponibleUniquement === 'true',
    );
  }

  @Post('validate-import')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.CREATED)
  async validerImportProduits(
    @Body()
    body: {
      nom_fichier?: string;
      produits: Array<{
        id?: string;
        lot_import_id?: string;
        numero_serie: string;
        numero_lot: string;
        payload_qr: string;
        code_qr: string;
        entreprise?: string;
        categorie?: string;
        modele: string;
        combustible?: string;
        materiau?: string;
        prix_indicatif?: number;
        masse?: number;
        rendement?: number;
        economie_combustible?: number;
        dimensions?: string;
        conformite?: string;
        norme_reference?: string;
        chambre_combustion?: string;
        epaisseur_insert?: number;
        epaisseur_coque?: number;
        hauteur_pose_marmite?: number;
        duree_vie?: string;
        unites?: number;
        statut_conformite?: string;
        score_risque?: number;
        motifs_non_conformite?: string[];
        aspects_techniques?: AspectsTechniquesProduit;
      }>;
    },
  ) {
    const data = await this.productsService.validerEtSynchroniserProduits(
      body?.produits ?? [],
      body?.nom_fichier,
    );
    const echecsDolibarr = data.produits.filter(
      (produit) => !produit.dolibarr.dolibarr_synchronise,
    ).length;
    return {
      success: true,
      message: echecsDolibarr > 0
        ? `${data.produits.length} produit(s) validé(s), QR codes enregistrés; ${echecsDolibarr} synchronisation(s) Dolibarr en échec.`
        : `${data.produits.length} produit(s) validé(s), QR codes enregistrés et fiches Dolibarr synchronisées.`,
      data,
    };
  }

  @Delete('imports')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  async supprimerProduitsImportes(@Query('lotId') lotId: string) {
    const data = await this.productsService.supprimerProduitsImportes(lotId);
    return {
      success: true,
      message: `${data.produits_supprimes} produit(s), ${data.lots_produits_supprimes} lot(s) produit et ${data.lots_imports_supprimes} lot(s) d’import supprimé(s) de PostgreSQL.`,
      data,
    };
  }

  @Delete('imports/draft')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  async supprimerBrouillonImport(@Query('lotId') lotId: string) {
    const data = await this.productsService.supprimerProduitsImportes(
      lotId,
      true,
    );
    return {
      success: true,
      message: `${data.produits_supprimes} produit(s), ${data.lots_produits_supprimes} lot(s) produit et ${data.lots_imports_supprimes} lot(s) d’import du brouillon supprimé(s) de PostgreSQL.`,
      data,
    };
  }

  @Get('search')
  rechercher(
    @Query('q') query: string,
    @CurrentUser() user: User,
    @Query('mode') mode?: string,
    @Query('disponibleUniquement') disponibleUniquement?: string,
  ) {
    return this.productsService.rechercher(
      query,
      user,
      mode === 'numero_serie',
      disponibleUniquement === 'true',
    );
  }

  /**
   * GET /api/v1/products/lots
   * Lots sélectionnables dans le formulaire de création d'entreprise /
   * compte responsable fournisseur, avec caractéristiques et références.
   */
  @Get('lots')
  listerLots(
    @Query('entrepriseId') entrepriseId: string | undefined,
    @CurrentUser() user: User,
  ) {
    return this.productsService.listerLotsProduit(entrepriseId, user);
  }

  /**
   * GET /api/v1/products/fiches-techniques
   * Fiches techniques des foyers enregistrés (une par lot), dans le périmètre
   * de l'utilisateur : tout pour le superadmin, ses lots pour une entreprise.
   */
  @Get('fiches-techniques')
  listerFichesTechniques(@CurrentUser() user: User) {
    return this.productsService.listerFichesTechniques(user);
  }

  @Get('tracabilite/:numeroSerie')
  obtenirTracabiliteParNumeroSerie(
    @Param('numeroSerie') numeroSerie: string,
    @CurrentUser() user: User,
  ) {
    return this.productHistoryService.obtenirHistoriqueParNumeroSerie(
      numeroSerie,
      user,
    );
  }

  @Get(':id/details')
  obtenirDetails(@Param('id') id: string, @CurrentUser() user: User) {
    return this.productsService.obtenirDetails(id, user);
  }

  @Get(':id/history')
  obtenirHistorique(@Param('id') id: string, @CurrentUser() user: User) {
    return this.productHistoryService.obtenirHistorique(id, user);
  }

  @Get(':id/map')
  obtenirTrajet(
    @Param('id') id: string,
    @Query() filtres: CartographieQueryDto,
    @CurrentUser() user: User,
  ) {
    return this.productsService.obtenirTrajet(id, filtres, user);
  }

  @Get(':id')
  obtenir(@Param('id') id: string, @CurrentUser() user: User) {
    return this.productsService.trouverParId(id, user);
  }
}
