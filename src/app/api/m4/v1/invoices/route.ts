import { NextResponse } from 'next/server';
import { generateTraceId } from '@/lib/auth/response';
import { authorizePartnerOrAdmin } from '@/lib/auth/partner-guard';
import { getPartnerInvoices } from '@/lib/services/invoice.service';
import { handleInvoiceOrderError } from '@/lib/services/invoice-order-http';

export async function GET(request: Request) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();
  try {
    const auth = await authorizePartnerOrAdmin(request, {
      traceId,
      requireAuth: true,
      allowAdmin: false,
    });
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const result = await getPartnerInvoices({
      partner_id: auth.partnerProfile!.partner_id,
      status: searchParams.get('status') || undefined,
      search: searchParams.get('search') || undefined,
      page: searchParams.get('page') ? Number(searchParams.get('page')) : undefined,
      limit: searchParams.get('limit') ? Number(searchParams.get('limit')) : undefined,
    });

    return NextResponse.json(
      { success: true, data: result.items, meta: result.meta },
      { status: 200, headers: { 'X-Request-Id': traceId } }
    );
  } catch (error) {
    return handleInvoiceOrderError(error, traceId, 'Gagal memuat daftar invoice.');
  }
}
