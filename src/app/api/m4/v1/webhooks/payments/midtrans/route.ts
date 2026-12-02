import { createAuthErrorResponse, createSuccessResponse, generateTraceId } from '@/lib/auth/response';
import { handleMidtransWebhook } from '@/lib/services/tracking-payment.service';
import { handleInvoiceOrderError } from '@/lib/services/invoice-order-http';

export async function POST(request: Request) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return createAuthErrorResponse('INVALID_BODY', 'Payload webhook wajib berupa JSON yang valid.', traceId, 400);
    }

    const result = await handleMidtransWebhook(body);
    return createSuccessResponse(result, 200, traceId);
  } catch (error) {
    return handleInvoiceOrderError(error, traceId, 'Gagal memproses notifikasi webhook Midtrans.');
  }
}
