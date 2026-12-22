import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  UnauthorizedException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Response, Request } from 'express';

/**
 * Filtre global pour intercepter et formater proprement les erreurs d'authentification
 * HTTP 401 (non authentifié / compte inactif / mot de passe invalide)
 * et d'autorisation HTTP 403 (rôle ou sous-rôle insuffisant).
 */
@Catch(UnauthorizedException, ForbiddenException)
export class AuthExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(AuthExceptionFilter.name);

  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const status = exception.getStatus();
    const exceptionResponse = exception.getResponse();

    let message = exception.message;
    let error =
      status === HttpStatus.UNAUTHORIZED ? 'Unauthorized' : 'Forbidden';

    if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
      const responseBody = exceptionResponse as Record<string, unknown>;
      const responseMessage = responseBody.message;
      if (typeof responseMessage === 'string') {
        message = responseMessage;
      } else if (
        Array.isArray(responseMessage) &&
        responseMessage.every(
          (item): item is string => typeof item === 'string',
        )
      ) {
        message = responseMessage.join(', ');
      }
      if (typeof responseBody.error === 'string') {
        error = responseBody.error;
      }
    }

    this.logger.warn(
      `[${request.method} ${request.path}] ${status} ${error} - ${message} (IP: ${request.ip})`,
    );

    response.status(status).json({
      success: false,
      statusCode: status,
      error,
      message,
      timestamp: new Date().toISOString(),
      path: request.path,
    });
  }
}
