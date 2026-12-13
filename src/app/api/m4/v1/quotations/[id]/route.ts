import { generateTraceId, createAuthErrorResponse, createSuccessResponse } from '@/lib/auth/response';
import { requireServicePartner } from '@/lib/auth/partner-guard';
import { getQuotationById, QuotationNotFoundError } from '@/lib/services/quotation.service';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();

  try {
    const auth = await requireServicePartner(request, { traceId, allowCustomer: true, requireAuth: true });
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

    if (auth.isCustomer && auth.authUser) {
      // Skema v4.2 menghapus kolom customers.user_id (Customer tidak login di M4).
      return createAuthErrorResponse(
        'FORBIDDEN',
        'Akses penawaran melalui akun Customer telah dinonaktifkan pada skema v4.2.',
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
