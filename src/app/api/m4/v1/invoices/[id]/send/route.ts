import { createSuccessResponse, generateTraceId } from '@/lib/auth/response';
import { authorizePartnerOrAdmin } from '@/lib/auth/partner-guard';
import { sendInvoiceViaWhatsApp } from '@/lib/services/invoice.service';
import { handleInvoiceOrderError } from '@/lib/services/invoice-order-http';

export async function POST(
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
    const result = await sendInvoiceViaWhatsApp(id, auth.partnerProfile!.partner_id);
    return createSuccessResponse(result, 200, traceId);
  } catch (error) {
    return handleInvoiceOrderError(error, traceId, 'Gagal menyiapkan pengiriman invoice via WhatsApp.');
  }
}
