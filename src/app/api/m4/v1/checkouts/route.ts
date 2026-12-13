import { createAuthErrorResponse, createSuccessResponse, generateTraceId } from '@/lib/auth/response';
import { resolveRequestCaller } from '@/lib/services/service-request.service';
import { createCheckoutInvoice } from '@/lib/services/checkout.service';
import { handleInvoiceOrderError } from '@/lib/services/invoice-order-http';

export async function POST(request: Request) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();
  try {
    const caller = await resolveRequestCaller(request);
    if (caller.invalidToken || (!caller.isServiceCaller && !caller.user)) {
      return createAuthErrorResponse('UNAUTHENTICATED', 'X-Service-Key Modul 5 diperlukan.', traceId, 401);
    }
    if (!caller.isServiceCaller) {
      return createAuthErrorResponse(
        'FORBIDDEN',
        'Checkout produk hanya dapat dipanggil oleh Modul 5 menggunakan X-Service-Key.',
        traceId,
        403
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return createAuthErrorResponse('INVALID_BODY', 'Payload request body wajib berupa JSON yang valid.', traceId, 400);
    }

    const invoice = await createCheckoutInvoice(body);
    return createSuccessResponse(invoice, 201, traceId);
  } catch (error) {
    return handleInvoiceOrderError(error, traceId, 'Gagal memproses checkout produk.');
  }
}
