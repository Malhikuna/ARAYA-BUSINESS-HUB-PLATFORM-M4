import { createSuccessResponse, generateTraceId } from '@/lib/auth/response';
import { createPaymentForTrackingCode } from '@/lib/services/tracking-payment.service';
import { handleInvoiceOrderError } from '@/lib/services/invoice-order-http';

export async function POST(
  request: Request,
  context: { params: Promise<{ kode: string }> }
) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();
  try {
    const { kode } = await context.params;
    const payment = await createPaymentForTrackingCode(kode);
    return createSuccessResponse(payment, 201, traceId);
  } catch (error) {
    return handleInvoiceOrderError(error, traceId, 'Gagal membuat sesi pembayaran Midtrans.');
  }
}
