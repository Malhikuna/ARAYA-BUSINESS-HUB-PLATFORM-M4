import { createAuthErrorResponse, createSuccessResponse, generateTraceId } from '@/lib/auth/response';
import { checkRateLimit, extractTrackingRateLimitKey } from '@/lib/auth/rate-limit';
import { resolveRequestCaller } from '@/lib/services/service-request.service';
import { createPaymentForTrackingCode } from '@/lib/services/tracking-payment.service';
import { handleInvoiceOrderError } from '@/lib/services/invoice-order-http';

export async function POST(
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
        'Endpoint pembayaran kode lacak hanya dapat dipanggil oleh Modul 5 menggunakan X-Service-Key.',
        traceId,
        403
      );
    }

    const { kode } = await context.params;
    const rate = checkRateLimit(extractTrackingRateLimitKey(request, kode, 'payments'));
    if (!rate.allowed) {
      const res = createAuthErrorResponse(
        'TOO_MANY_REQUESTS',
        'Terlalu banyak percobaan pembayaran. Silakan coba lagi beberapa saat lagi.',
        traceId,
        429
      );
      res.headers.set('Retry-After', String(rate.retryAfterSeconds));
      return res;
    }

    const payment = await createPaymentForTrackingCode(kode);
    return createSuccessResponse(payment, 201, traceId);
  } catch (error) {
    return handleInvoiceOrderError(error, traceId, 'Gagal membuat sesi pembayaran Midtrans.');
  }
}
