import { NextResponse } from 'next/server';
import { createAuthErrorResponse, generateTraceId } from '@/lib/auth/response';
import { requireServicePartner } from '@/lib/auth/partner-guard';
import { getQuotationById, QuotationNotFoundError } from '@/lib/services/quotation.service';
import { buildQuotationDetailPdfBytes } from '@/lib/export-quotation-pdf';
import { mapDatabaseRowToQuotation } from '@/lib/data/mock-quotations';
import type { DbQuotationRow } from '@/types/quotation';

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/m4/v1/quotations/[id]/pdf (PRD §6.2 / UC-04):
 * Mengonversi detail penawaran milik Partner Jasa menjadi dokumen PDF (application/pdf).
 */
export async function GET(request: Request, { params }: RouteParams) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();

  try {
    const auth = await requireServicePartner(request, { traceId, requireAuth: true });
    if (!auth.ok) {
      return auth.response;
    }

    const { id } = await params;
    const raw = await getQuotationById(id);

    if (auth.partnerProfile && raw.partner_id !== auth.partnerProfile.partner_id) {
      return createAuthErrorResponse(
        'FORBIDDEN',
        'Anda tidak memiliki akses mengunduh PDF penawaran milik partner lain.',
        traceId,
        403
      );
    }

    const quotation = mapDatabaseRowToQuotation(raw as unknown as DbQuotationRow);
    const pdfBytes = buildQuotationDetailPdfBytes(quotation);
    const safeDoc = quotation.quotation_number.replace(/[^a-zA-Z0-9-_]/g, '-');

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="penawaran-${safeDoc}.pdf"`,
        'Cache-Control': 'no-store',
        'X-Request-Id': traceId,
      },
    });
  } catch (error) {
    if (error instanceof QuotationNotFoundError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 404);
    }
    const message = error instanceof Error ? error.message : 'Gagal membuat dokumen PDF penawaran.';
    return createAuthErrorResponse('INTERNAL_SERVER_ERROR', message, traceId, 500);
  }
}
