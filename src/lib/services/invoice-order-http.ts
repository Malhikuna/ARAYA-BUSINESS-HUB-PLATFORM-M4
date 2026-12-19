import { createAuthErrorResponse } from '../auth/response';
import {
  InvoiceOrderConflictError,
  InvoiceOrderForbiddenError,
  InvoiceOrderNotFoundError,
  InvoiceOrderUnauthorizedError,
  InvoiceOrderUnprocessableError,
  InvoiceOrderValidationError,
} from './invoice-order.schema';

export function handleInvoiceOrderError(error: unknown, traceId: string, fallbackMessage: string) {
  if (error instanceof InvoiceOrderValidationError) {
    return createAuthErrorResponse(error.code, error.message, traceId, 400, error.fields);
  }
  if (error instanceof InvoiceOrderUnauthorizedError) {
    return createAuthErrorResponse(error.code, error.message, traceId, 401);
  }
  if (error instanceof InvoiceOrderForbiddenError) {
    return createAuthErrorResponse(error.code, error.message, traceId, 403);
  }
  if (error instanceof InvoiceOrderNotFoundError) {
    return createAuthErrorResponse(error.code, error.message, traceId, 404);
  }
  if (error instanceof InvoiceOrderConflictError) {
    return createAuthErrorResponse(error.code, error.message, traceId, 409);
  }
  if (error instanceof InvoiceOrderUnprocessableError) {
    return createAuthErrorResponse(error.code, error.message, traceId, 422);
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  return createAuthErrorResponse('INTERNAL_SERVER_ERROR', message, traceId, 500);
}
