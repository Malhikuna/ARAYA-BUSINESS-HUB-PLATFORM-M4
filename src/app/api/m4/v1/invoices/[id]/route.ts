import { createSuccessResponse, generateTraceId } from '@/lib/auth/response';
import { authorizePartnerOrAdmin } from '@/lib/auth/partner-guard';
import { getPartnerInvoiceById } from '@/lib/services/invoice.service';
import { handleInvoiceOrderError } from '@/lib/services/invoice-order-http';

export async function GET(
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

    const { id } = await context.params;
    const invoice = await getPartnerInvoiceById(id, auth.partnerProfile!.partner_id);
    return createSuccessResponse(invoice, 200, traceId);
  } catch (error) {
    return handleInvoiceOrderError(error, traceId, 'Gagal memuat detail invoice.');
  }
}
