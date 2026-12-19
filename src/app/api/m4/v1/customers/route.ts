import { NextResponse } from 'next/server';
import { generateTraceId, createAuthErrorResponse, createSuccessResponse } from '@/lib/auth/response';
import { authorizePartnerOrAdmin } from '@/lib/auth/partner-guard';
import {
  getCustomers,
  createCustomer,
  CustomerValidationError,
  CustomerUnprocessableError,
  DuplicateCustomerError,
} from '@/lib/services/customer.service';

export async function GET(request: Request) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();

  try {
    const auth = await authorizePartnerOrAdmin(request, { traceId, requireAuth: true });
    if (!auth.ok) {
      return auth.response;
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || undefined;
    const partner_id = auth.partnerProfile
      ? auth.partnerProfile.partner_id
      : searchParams.get('partner_id') || undefined;
    const page = searchParams.get('page') ? Number(searchParams.get('page')) : undefined;
    const limit = searchParams.get('limit') ? Number(searchParams.get('limit')) : undefined;

    const result = await getCustomers({ search, partner_id, page, limit });

    return NextResponse.json(
      {
        success: true,
        data: result.items,
        meta: result.meta,
      },
      {
        status: 200,
        headers: { 'X-Request-Id': traceId },
      }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Terjadi kesalahan internal server.';
    return createAuthErrorResponse('INTERNAL_SERVER_ERROR', message, traceId, 500);
  }
}

export async function POST(request: Request) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();

  try {
    const auth = await authorizePartnerOrAdmin(request, { traceId, requireAuth: true });
    if (!auth.ok) {
      return auth.response;
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return createAuthErrorResponse('INVALID_BODY', 'Payload request body wajib berupa JSON yang valid.', traceId, 400);
    }

    const customer = await createCustomer(
      {
        name: body.name,
        email: body.email,
        phone: body.phone,
        address: body.address,
        partner_id: body.partner_id,
      },
      auth.partnerProfile?.partner_id,
      { isAdmin: auth.isAdmin }
    );

    return createSuccessResponse(customer, 201, traceId);
  } catch (error) {
    if (error instanceof CustomerValidationError) {
      return createAuthErrorResponse('VALIDATION_ERROR', error.message, traceId, 422, error.fields);
    }

    if (error instanceof CustomerUnprocessableError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 422, error.fields);
    }

    if (error instanceof DuplicateCustomerError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 409, {
        [error.field]: error.message,
      });
    }

    const message = error instanceof Error ? error.message : 'Gagal menyimpan data pelanggan.';
    return createAuthErrorResponse('INTERNAL_SERVER_ERROR', message, traceId, 500);
  }
}
