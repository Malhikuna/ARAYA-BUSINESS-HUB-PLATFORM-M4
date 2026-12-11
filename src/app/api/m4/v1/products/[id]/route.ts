import { NextResponse } from 'next/server';
import { generateTraceId, createAuthErrorResponse, createSuccessResponse } from '@/lib/auth/response';
import { resolveRequestAuthUser } from '@/lib/auth/guard';
import { authorizePartnerOrAdmin, isPartnerRole } from '@/lib/auth/partner-guard';
import {
  PartnerForbiddenError,
  resolveAndVerifyPartnerProfile,
} from '@/lib/services/partner-profile.service';
import {
  getProductById,
  updateProduct,
  deleteProduct,
  normalizeProductType,
  ProductNotFoundError,
  ProductValidationError,
  ProductUnprocessableError,
  DuplicateSkuError,
  ProductHasTransactionsError,
} from '@/lib/services/product.service';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();

  try {
    const { id } = await params;
    const { user, bearerToken, invalidToken } = await resolveRequestAuthUser(request);

    if (invalidToken) {
      return createAuthErrorResponse(
        'UNAUTHENTICATED',
        'Token otentikasi tidak valid atau telah kedaluwarsa.',
        traceId,
        401
      );
    }

    let expectedType: string | null = null;
    let expectedPartnerId: string | null = null;
    if (user && isPartnerRole(user.role)) {
      const profile = await resolveAndVerifyPartnerProfile(user, { bearerToken });
      expectedType = profile.tipe_usaha === 'jasa' ? 'SERVICE' : 'PRODUCT';
      expectedPartnerId = profile.partner_id;
    }

    const product = await getProductById(id);
    if (!user && !product.is_active) {
      return createAuthErrorResponse('PRODUCT_NOT_FOUND', `Produk atau jasa dengan ID '${id}' tidak ditemukan.`, traceId, 404);
    }
    if (expectedType && product.type !== expectedType) {
      const message =
        product.type === 'SERVICE'
          ? 'Item ini merupakan layanan jasa dan hanya dapat diakses oleh akun Partner Jasa.'
          : 'Item ini merupakan produk barang dan hanya dapat diakses oleh akun Partner Produk.';
      return createAuthErrorResponse('FORBIDDEN', message, traceId, 403);
    }
    if (expectedPartnerId && product.partner_id !== expectedPartnerId) {
      const itemLabel = product.type === 'SERVICE' ? 'layanan jasa' : 'produk';
      return createAuthErrorResponse(
        'FORBIDDEN',
        `Anda tidak memiliki izin untuk mengakses ${itemLabel} milik partner lain.`,
        traceId,
        403
      );
    }

    return createSuccessResponse(product, 200, traceId);
  } catch (error) {
    if (error instanceof PartnerForbiddenError) {
      return createAuthErrorResponse('FORBIDDEN', error.message, traceId, 403);
    }
    if (error instanceof ProductNotFoundError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 404);
    }

    const message = error instanceof Error ? error.message : 'Terjadi kesalahan sistem.';
    return createAuthErrorResponse('INTERNAL_SERVER_ERROR', message, traceId, 500);
  }
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();

  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return createAuthErrorResponse('INVALID_BODY', 'Payload request body wajib berupa JSON yang valid.', traceId, 400);
    }

    const auth = await authorizePartnerOrAdmin(request, { traceId, requireAuth: true });
    if (!auth.ok) {
      return auth.response;
    }

    if (auth.partnerProfile) {
      const existing = await getProductById(id);
      const expectedType = auth.partnerProfile.tipe_usaha === 'jasa' ? 'SERVICE' : 'PRODUCT';
      if (existing.type !== expectedType) {
        const message =
          existing.type === 'SERVICE'
            ? 'Item ini merupakan layanan jasa dan tidak dapat diubah oleh akun Partner Produk.'
            : 'Item ini merupakan produk barang dan tidak dapat diubah oleh akun Partner Jasa.';
        return createAuthErrorResponse('FORBIDDEN', message, traceId, 403);
      }
      if (existing.partner_id !== auth.partnerProfile.partner_id) {
        const itemLabel = existing.type === 'SERVICE' ? 'layanan jasa' : 'produk';
        return createAuthErrorResponse(
          'FORBIDDEN',
          `Anda tidak memiliki izin untuk mengubah ${itemLabel} milik partner lain.`,
          traceId,
          403
        );
      }

      const rawType = (body as Record<string, unknown>).type;
      if (typeof rawType === 'string' && rawType.trim()) {
        const normalized = normalizeProductType(rawType);
        if (['PRODUCT', 'SERVICE'].includes(normalized) && normalized !== expectedType) {
          const message =
            auth.partnerProfile.tipe_usaha === 'jasa'
              ? 'Akun Partner Jasa hanya dapat mengelola item bertipe layanan jasa.'
              : 'Akun Partner Produk hanya dapat mengelola item bertipe produk barang.';
          return createAuthErrorResponse('FORBIDDEN', message, traceId, 403);
        }
      }
    }

    const updated = await updateProduct(id, body);
    return createSuccessResponse(updated, 200, traceId);
  } catch (error) {
    if (error instanceof ProductNotFoundError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 404);
    }

    if (error instanceof ProductValidationError) {
      return createAuthErrorResponse('VALIDATION_ERROR', error.message, traceId, 422, error.fields);
    }

    if (error instanceof ProductUnprocessableError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 422, error.fields);
    }

    if (error instanceof DuplicateSkuError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 409, {
        sku: error.message,
      });
    }

    const message = error instanceof Error ? error.message : 'Gagal memperbarui produk/jasa.';
    return createAuthErrorResponse('INTERNAL_SERVER_ERROR', message, traceId, 500);
  }
}

// Kompatibilitas spesifikasi PRD Bab 6.2 (PUT & PATCH)
export const PUT = PATCH;

export async function DELETE(request: Request, { params }: RouteParams) {
  const traceId = request.headers.get('x-request-id') || generateTraceId();

  try {
    const { id } = await params;
    const auth = await authorizePartnerOrAdmin(request, { traceId, requireAuth: true });
    if (!auth.ok) {
      return auth.response;
    }

    if (auth.partnerProfile) {
      const existing = await getProductById(id);
      const expectedType = auth.partnerProfile.tipe_usaha === 'jasa' ? 'SERVICE' : 'PRODUCT';
      if (existing.type !== expectedType) {
        const message =
          existing.type === 'SERVICE'
            ? 'Item ini merupakan layanan jasa dan tidak dapat dihapus oleh akun Partner Produk.'
            : 'Item ini merupakan produk barang dan tidak dapat dihapus oleh akun Partner Jasa.';
        return createAuthErrorResponse('FORBIDDEN', message, traceId, 403);
      }
      if (existing.partner_id !== auth.partnerProfile.partner_id) {
        const itemLabel = existing.type === 'SERVICE' ? 'layanan jasa' : 'produk';
        return createAuthErrorResponse(
          'FORBIDDEN',
          `Anda tidak memiliki izin untuk menghapus ${itemLabel} milik partner lain.`,
          traceId,
          403
        );
      }
    }

    await deleteProduct(id);

    return NextResponse.json(
      {
        success: true,
        data: { id, deleted: true },
        meta: { message: 'Produk/jasa berhasil dihapus.' },
      },
      {
        status: 200,
        headers: { 'X-Request-Id': traceId },
      }
    );
  } catch (error) {
    if (error instanceof ProductNotFoundError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 404);
    }

    if (error instanceof ProductHasTransactionsError) {
      return createAuthErrorResponse(error.code, error.message, traceId, 400);
    }

    const message = error instanceof Error ? error.message : 'Gagal menghapus produk/jasa.';
    return createAuthErrorResponse('INTERNAL_SERVER_ERROR', message, traceId, 500);
  }
}
