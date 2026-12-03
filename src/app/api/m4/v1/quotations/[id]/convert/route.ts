import { createSuccessResponse, generateTraceId } from '@/lib/auth/response';
import { requireServicePartner } from '@/lib/auth/partner-guard';
import { convertQuotationToInvoice } from '@/lib/services/invoice.service';
import { handleInvoiceOrderError } from '@/lib/services/invoice-order-http';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();
  try {
    const auth = await requireServicePartner(request, { traceId, requireAuth: true });
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    const invoice = await convertQuotationToInvoice(id, auth.partnerProfile!.partner_id);
    return createSuccessResponse(invoice, 201, traceId);
  } catch (error) {
    return handleInvoiceOrderError(error, traceId, 'Gagal menerbitkan invoice dari penawaran.');
  }
}
