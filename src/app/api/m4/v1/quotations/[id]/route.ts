import { generateTraceId, createAuthErrorResponse, createSuccessResponse } from '@/lib/auth/response';
import { requireServicePartner } from '@/lib/auth/partner-guard';
import {
  getQuotationById,
  updateQuotation,
  InvalidQuotationStatusError,
  QuotationForbiddenError,
  QuotationNotFoundError,
  QuotationValidationError,
} from '@/lib/services/quotation.service';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();

  try {
    const auth = await requireServicePartner(request, { traceId, requireAuth: true });
    if (!auth.ok) {
      return auth.response;
    }

    const { id } = await params;
    const quotation = await getQuotationById(id);

    if (auth.partnerProfile && quotation.partner_id !== auth.partnerProfile.partner_id) {
      return createAuthErrorResponse(
        'FORBIDDEN',
        'Anda tidak memiliki akses ke penawaran partner lain.',
        traceId,
        403
      );
    }

    return createSuccessResponse(quotation, 200, traceId);
  } catch (error) {
    if (error instanceof QuotationNotFoundError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 404);
    }

    const message = error instanceof Error ? error.message : 'Terjadi kesalahan sistem.';
    return createAuthErrorResponse('INTERNAL_SERVER_ERROR', message, traceId, 500);
  }
}

export async function PUT(request: Request, { params }: RouteParams) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();

  try {
    const auth = await requireServicePartner(request, { traceId, requireAuth: true });
    if (!auth.ok) {
      return auth.response;
    }
    if (!auth.partnerProfile) {
      return createAuthErrorResponse('FORBIDDEN', 'Khusus Partner Jasa terverifikasi.', traceId, 403);
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return createAuthErrorResponse('INVALID_BODY', 'Payload request body wajib berupa JSON yang valid.', traceId, 400);
    }

    const { id } = await params;
    const updated = await updateQuotation(id, body, auth.partnerProfile.partner_id);
    return createSuccessResponse(updated, 200, traceId);
  } catch (error) {
    if (error instanceof QuotationNotFoundError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 404);
    }
    if (error instanceof QuotationForbiddenError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 403);
    }
    if (error instanceof InvalidQuotationStatusError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 422);
    }
    if (error instanceof QuotationValidationError) {
      return createAuthErrorResponse('VALIDATION_ERROR', error.message, traceId, 400, error.fields);
    }

    const message = error instanceof Error ? error.message : 'Gagal memperbarui penawaran.';
    return createAuthErrorResponse('INTERNAL_SERVER_ERROR', message, traceId, 500);
  }
}
