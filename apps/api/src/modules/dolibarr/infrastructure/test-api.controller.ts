import {
  Controller,
  Get,
  Query,
  HttpException,
  HttpStatus,
} from '@nestjs/common';

import { isAxiosError } from 'axios';
import { DolibarrApiClient } from './dolibarr-api.client';
import { decrireCorpsErreurDolibarr } from './dolibarr-error-response';

@Controller('test-api')
export class TestApiController {
  constructor(private readonly dolibarrApiClient: DolibarrApiClient) {}

  @Get('products')
  async testGetProducts(@Query('limit') limit?: string) {
    try {
      const products = await this.dolibarrApiClient.getProducts(
        Number(limit) || 5,
        0,
      );

      return {
        success: true,
        message: 'Connexion à Dolibarr réussie !',
        total: Array.isArray(products) ? products.length : undefined,
        data: products,
      };
    } catch (error: unknown) {
      // Vérifier si l'erreur vient d'Axios
      const axiosError = isAxiosError(error) ? error : null;

      throw new HttpException(
        {
          success: false,
          message: 'Échec de la connexion à Dolibarr',
          error:
            axiosError?.response?.data !== undefined
              ? decrireCorpsErreurDolibarr(axiosError.response.data)
              : error instanceof Error
                ? error.message
                : 'Une erreur inconnue est survenue',
        },
        axiosError?.response?.status ?? HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
