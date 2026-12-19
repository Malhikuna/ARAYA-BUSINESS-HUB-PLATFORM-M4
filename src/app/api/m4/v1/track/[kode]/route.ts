import { createAuthErrorResponse, createSuccessResponse, generateTraceId } from '@/lib/auth/response';
import { checkRateLimit, extractTrackingRateLimitKey } from '@/lib/auth/rate-limit';
import { resolveRequestCaller } from '@/lib/services/service-request.service';
import { getTrackingByCode } from '@/lib/services/tracking-payment.service';
import { handleInvoiceOrderError } from '@/lib/services/invoice-order-http';

export async function GET(
  request: Request,
  context: { params: Promise<{ kode: string }> }
) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();
  try {
    const caller = await resolveRequestCaller(request);
    if (caller.invalidToken || (!caller.isServiceCaller && !caller.user)) {
      return createAuthErrorResponse('UNAUTHENTICATED', 'X-Service-Key Modul 5 diperlukan.', traceId, 401);
    }
    if (!caller.isServiceCaller) {
      return createAuthErrorResponse(
        'FORBIDDEN',
        'Endpoint pelacakan pesanan hanya dapat dipanggil oleh Modul 5 menggunakan X-Service-Key.',
        traceId,
        403
      );
    }

    const { kode } = await context.params;
    const rate = checkRateLimit(extractTrackingRateLimitKey(request, kode, 'status'));
    if (!rate.allowed) {
      const res = createAuthErrorResponse(
        'TOO_MANY_REQUESTS',
        'Terlalu banyak percobaan pelacakan. Silakan coba lagi beberapa saat lagi.',
        traceId,
        429
      );
      res.headers.set('Retry-After', String(rate.retryAfterSeconds));
      return res;
    }

    const tracking = await getTrackingByCode(kode);
    return createSuccessResponse(tracking, 200, traceId);
  } catch (error) {
    return handleInvoiceOrderError(error, traceId, 'Gagal melacak status pesanan.');
  }
}
