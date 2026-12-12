import { createAuthErrorResponse, createSuccessResponse, generateTraceId } from '@/lib/auth/response';
import {
  createServiceRequest,
  isPartnerRole,
  resolveRequestCaller,
  resolveVerifiedServicePartner,
  SEEDED_PARTNER_JASA_ID,
  ServiceRequestForbiddenError,
  ServiceRequestUnprocessableError,
  ServiceRequestValidationError,
} from '@/lib/services/service-request.service';

/**
 * Mock simulator pengiriman form Permintaan Jasa dari Modul 5 (khusus dev/testing).
 */
export async function POST(request: Request) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();

  if (process.env.NODE_ENV === 'production') {
    return createAuthErrorResponse(
      'FORBIDDEN',
      'Endpoint simulator M5 dinonaktifkan pada lingkungan produksi.',
      traceId,
      403
    );
  }

  try {
    const caller = await resolveRequestCaller(request);
    if (caller.invalidToken || (!caller.isServiceCaller && !caller.user)) {
      return createAuthErrorResponse('UNAUTHENTICATED', 'Autentikasi diperlukan untuk simulator M5.', traceId, 401);
    }

    let defaultPartnerId = SEEDED_PARTNER_JASA_ID;
    if (caller.user && isPartnerRole(caller.user.role)) {
      const partner = await resolveVerifiedServicePartner(caller.user);
      defaultPartnerId = partner.partner_id;
    } else if (!caller.isServiceCaller) {
      return createAuthErrorResponse(
        'FORBIDDEN',
        'Simulasi permintaan jasa hanya dapat dijalankan oleh Partner Jasa terverifikasi atau layanan internal.',
        traceId,
        403
      );
    }

    const overrides = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const stamp = Date.now();
    const payload = {
      partner_id: defaultPartnerId,
      customer_name: 'Dudi Santoso (Simulasi M5)',
      customer_email: 'dudi.santoso@gmail.com',
      customer_phone: '+6281711223344',
      title: `Permintaan Jasa Simulasi M5 #${stamp}`,
      description: 'Permintaan layanan uji coba yang dikirim melalui mock simulator M5.',
      ...(overrides && typeof overrides === 'object' ? overrides : {}),
    };

    const created = await createServiceRequest(payload);
    return createSuccessResponse(created, 201, traceId);
  } catch (error) {
    if (error instanceof ServiceRequestValidationError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 400, error.fields);
    }
    if (error instanceof ServiceRequestUnprocessableError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 422);
    }
    if (error instanceof ServiceRequestForbiddenError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 403);
    }
    const message = error instanceof Error ? error.message : 'Gagal menjalankan simulator M5.';
    return createAuthErrorResponse('INTERNAL_SERVER_ERROR', message, traceId, 500);
  }
}
