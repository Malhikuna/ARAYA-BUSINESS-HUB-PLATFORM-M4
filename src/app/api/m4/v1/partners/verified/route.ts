import { generateTraceId, createAuthErrorResponse, createSuccessResponse } from '@/lib/auth/response';
import { authorizePartnerOrAdmin } from '@/lib/auth/partner-guard';
import {
  listVerifiedPartnersFromDb,
  type VerifiedPartnerTipeUsaha,
} from '@/lib/services/partner-profile.service';

export async function GET(request: Request) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();

  try {
    const auth = await authorizePartnerOrAdmin(request, { traceId, requireAuth: true });
    if (!auth.ok) {
      return auth.response;
    }

    const { searchParams } = new URL(request.url);
    const rawType = (searchParams.get('type') || '').trim().toUpperCase();
    const tipeFilter: VerifiedPartnerTipeUsaha | undefined =
      rawType === 'PRODUCT' || rawType === 'SERVICE' ? rawType : undefined;

    const partners = await listVerifiedPartnersFromDb(tipeFilter);
    return createSuccessResponse(partners, 200, traceId);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gagal memuat daftar partner terverifikasi.';
    return createAuthErrorResponse('INTERNAL_SERVER_ERROR', message, traceId, 500);
  }
}
