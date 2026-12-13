import { createAuthErrorResponse, createSuccessResponse, generateTraceId } from '@/lib/auth/response';
import { authorizePartnerOrAdmin } from '@/lib/auth/partner-guard';
import { updatePartnerOrderStatus } from '@/lib/services/order.service';
import { handleInvoiceOrderError } from '@/lib/services/invoice-order-http';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();
  try {
    const auth = await authorizePartnerOrAdmin(request, {
      traceId,
      requireAuth: true,
      allowAdmin: false,
    });
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return createAuthErrorResponse('INVALID_BODY', 'Payload request body wajib berupa JSON yang valid.', traceId, 400);
    }

    const { id } = await context.params;
    const updated = await updatePartnerOrderStatus(id, auth.partnerProfile!.partner_id, body);
    return createSuccessResponse(updated, 200, traceId);
  } catch (error) {
    return handleInvoiceOrderError(error, traceId, 'Gagal memperbarui status order.');
  }
}
