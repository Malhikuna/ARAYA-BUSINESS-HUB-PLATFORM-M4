import { createSuccessResponse, generateTraceId } from '@/lib/auth/response';
import { getTrackingByCode } from '@/lib/services/tracking-payment.service';
import { handleInvoiceOrderError } from '@/lib/services/invoice-order-http';

export async function GET(
  request: Request,
  context: { params: Promise<{ kode: string }> }
) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();
  try {
    const { kode } = await context.params;
    const tracking = await getTrackingByCode(kode);
    return createSuccessResponse(tracking, 200, traceId);
  } catch (error) {
    return handleInvoiceOrderError(error, traceId, 'Gagal melacak status pesanan.');
  }
}
