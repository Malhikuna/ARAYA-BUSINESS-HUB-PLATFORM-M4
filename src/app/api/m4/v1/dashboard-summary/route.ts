import { generateTraceId, createAuthErrorResponse, createSuccessResponse } from '@/lib/auth/response';
import { prisma } from '@/lib/prisma';
import { resolveRequestCaller, isAdminRole, isPartnerRole } from '@/lib/services/service-request.service';
import {
  PartnerForbiddenError,
  resolveAndVerifyPartnerProfile,
} from '@/lib/services/partner-profile.service';
import { formatDecimalFixed } from '@/lib/services/invoice-order.schema';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isManagerRole(role: string): boolean {
  const lower = role.trim().toLowerCase();
  return lower === 'manajer' || lower === 'manager';
}

/**
 * Kontrak K-03 / BRQ-14: Ringkasan penjualan Modul 4 untuk Dashboard Modul 2, Admin, dan Partner.
 */
export async function GET(request: Request) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();

  try {
    const caller = await resolveRequestCaller(request);
    if (caller.invalidToken || (!caller.isServiceCaller && !caller.user)) {
      return createAuthErrorResponse(
        'UNAUTHENTICATED',
        'Autentikasi Bearer JWT atau X-Service-Key diperlukan.',
        traceId,
        401
      );
    }

    let partnerScopeId: string | undefined;
    if (caller.user) {
      if (isPartnerRole(caller.user.role)) {
        const authHeader = request.headers.get('authorization');
        const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
        const profile = await resolveAndVerifyPartnerProfile(caller.user, { bearerToken });
        partnerScopeId = profile.partner_id;
      } else if (!isAdminRole(caller.user.role) && !isManagerRole(caller.user.role)) {
        return createAuthErrorResponse(
          'FORBIDDEN',
          'Peran Anda tidak memiliki izin mengakses ringkasan dashboard penjualan.',
          traceId,
          403
        );
      }
    }

    const { searchParams } = new URL(request.url);
    const queryPartnerId = searchParams.get('partner_id')?.trim();
    if (!partnerScopeId && queryPartnerId) {
      if (!UUID_REGEX.test(queryPartnerId)) {
        return createSuccessResponse(
          {
            partner_id: queryPartnerId,
            total_products: 0,
            active_products: 0,
            total_customers: 0,
            total_quotations: 0,
            total_invoices: 0,
            paid_invoices: 0,
            unpaid_invoices: 0,
            total_orders: 0,
            total_revenue: '0.00',
          },
          200,
          traceId
        );
      }
      partnerScopeId = queryPartnerId.toLowerCase();
    }

    const partnerWhere = partnerScopeId ? { partner_id: partnerScopeId } : {};

    const [
      totalProducts,
      activeProducts,
      totalCustomers,
      totalQuotations,
      totalInvoices,
      paidInvoices,
      unpaidInvoices,
      totalOrders,
      revenueAgg,
    ] = await Promise.all([
      prisma.products_services.count({ where: partnerWhere }),
      prisma.products_services.count({ where: { ...partnerWhere, is_active: true } }),
      prisma.customers.count({ where: partnerWhere }),
      prisma.quotations.count({ where: partnerWhere }),
      prisma.invoices.count({ where: partnerWhere }),
      prisma.invoices.count({ where: { ...partnerWhere, status: { in: ['PAID', 'lunas'] } } }),
      prisma.invoices.count({ where: { ...partnerWhere, status: { in: ['UNPAID', 'belum_lunas'] } } }),
      prisma.orders.count({ where: partnerWhere }),
      prisma.invoices.aggregate({
        where: { ...partnerWhere, status: { in: ['PAID', 'lunas'] } },
        _sum: { total_amount: true },
      }),
    ]);

    return createSuccessResponse(
      {
        partner_id: partnerScopeId ?? null,
        total_products: totalProducts,
        active_products: activeProducts,
        total_customers: totalCustomers,
        total_quotations: totalQuotations,
        total_invoices: totalInvoices,
        paid_invoices: paidInvoices,
        unpaid_invoices: unpaidInvoices,
        total_orders: totalOrders,
        total_revenue: formatDecimalFixed(revenueAgg._sum.total_amount ?? 0),
      },
      200,
      traceId
    );
  } catch (error) {
    if (error instanceof PartnerForbiddenError) {
      return createAuthErrorResponse('FORBIDDEN', error.message, traceId, 403);
    }
    const message = error instanceof Error ? error.message : 'Gagal memuat ringkasan dashboard penjualan.';
    return createAuthErrorResponse('INTERNAL_SERVER_ERROR', message, traceId, 500);
  }
}
