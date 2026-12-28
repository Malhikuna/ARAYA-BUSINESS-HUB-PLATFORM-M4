import { requireServicePartner } from '@/lib/auth/partner-guard';
import { createAuthErrorResponse, createSuccessResponse, generateTraceId } from '@/lib/auth/response';
import {
  getServiceRequestById,
  ServiceRequestForbiddenError,
  ServiceRequestNotFoundError,
} from '@/lib/services/service-request.service';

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
    if (!auth.partnerProfile) {
      return createAuthErrorResponse(
        'FORBIDDEN',
        'Akses ditolak. Detail permintaan jasa hanya dapat diakses oleh Partner Jasa terverifikasi.',
        traceId,
        403
      );
    }
    const scopedPartnerId = auth.partnerProfile.partner_id;

    const { id } = await params;
    const item = await getServiceRequestById(id, scopedPartnerId);
    return createSuccessResponse(item, 200, traceId);
  } catch (error) {
    if (error instanceof ServiceRequestNotFoundError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 404);
    }
    if (error instanceof ServiceRequestForbiddenError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 403);
    }
    const message = error instanceof Error ? error.message : 'Gagal memuat detail permintaan jasa.';
    return createAuthErrorResponse('INTERNAL_SERVER_ERROR', message, traceId, 500);
  }
}
