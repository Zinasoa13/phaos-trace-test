import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  UnsupportedMediaTypeException,
  Logger,
} from '@nestjs/common';
import { Response, Request } from 'express';

/**
 * Filtre global qui intercepte UnsupportedMediaTypeException (HTTP 415)
 * et retourne une réponse JSON structurée en français.
 *
 * Enregistré via APP_FILTER dans CommonModule.
 */
@Catch(UnsupportedMediaTypeException)
export class UnsupportedMediaTypeFilter implements ExceptionFilter {
  private readonly logger = new Logger(UnsupportedMediaTypeFilter.name);

  catch(exception: UnsupportedMediaTypeException, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const status = exception.getStatus(); // 415

    const exceptionResponse = exception.getResponse() as
      | string
      | { message?: string | string[] };
    const rawMessage =
      typeof exceptionResponse === 'string'
        ? exceptionResponse
        : (exceptionResponse.message ?? 'Type de média non supporté.');

    // Normalise message en chaîne unique
    const message = Array.isArray(rawMessage)
      ? rawMessage.join(' | ')
      : rawMessage;

    this.logger.warn(
      `[${request.method} ${request.url}] 415 UnsupportedMediaType — ${message}`,
    );

    response.status(status).json({
      success: false,
      statusCode: 415,
      error: 'Unsupported Media Type',
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
