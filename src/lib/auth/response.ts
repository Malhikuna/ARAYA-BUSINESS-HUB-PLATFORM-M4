import { NextResponse } from 'next/server';
import type { UniformErrorResponse, UniformSuccessResponse, PaginationMeta } from './types';

/**
 * Generate trace_id unik berawalan 'req_' untuk pelacakan request
 */
export function generateTraceId(): string {
  const random = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  return `req_${random}`;
}

/**
 * Sanitasi pesan error HTTP 500 agar stack trace / path internal Prisma & Turbopack
 * tidak bocor ke UI, sekaligus menampilkan panduan jelas saat Docker DB lokal belum menyala.
 */
export function sanitizeServerErrorMessage(
  rawMessage: string,
  isProd: boolean = process.env.NODE_ENV === 'production'
): string {
  const text = rawMessage.trim();
  const isLocalDockerDb =
    /(?:127\.0\.0\.1|localhost):5433/i.test(text) ||
    (/can't reach database server/i.test(text) && /5433/.test(text));
  const isDbConnectionError =
    /can't reach database server|ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|P1001|P1002|P1008|P1017|connection terminated/i.test(
      text
    );
  const isRawInternalError =
    /Invalid\s+`.*`\s+invocation|__TURBOPACK__|[A-Za-z]:\\|\/\.next\/|prisma\.[a-z_]+\./i.test(text) ||
    text.includes('\n');

  if (isLocalDockerDb) {
    return isProd
      ? 'Layanan sedang mengalami gangguan sementara. Silakan coba beberapa saat lagi.'
      : 'Database lokal Docker (port 5433) belum menyala. Nyalakan Docker Desktop lalu jalankan `docker compose up -d`, kemudian klik Coba lagi.';
  }

  if (isDbConnectionError) {
    return isProd
      ? 'Layanan sedang mengalami gangguan sementara. Silakan coba beberapa saat lagi.'
      : 'Tidak dapat terhubung ke server database. Pastikan Docker PostgreSQL (port 5433) sudah aktif dan konfigurasi DATABASE_URL benar.';
  }

  if (isRawInternalError) {
    return isProd
      ? 'Terjadi kendala sementara pada sistem. Silakan coba beberapa saat lagi.'
      : 'Terjadi gangguan kueri/koneksi database lokal. Pastikan Docker PostgreSQL aktif dan migrasi Prisma sudah diterapkan (`npx prisma migrate deploy`).';
  }

  return text || 'Terjadi kendala sementara pada sistem. Silakan coba beberapa saat lagi.';
}

/**
 * Bangun respon error seragam sesuai Panduan API Bersama (Hal. 4 & 10)
 * Amplop: { success: false, error: { code, message, fields } }
 */
export function createAuthErrorResponse(
  code: string,
  message: string,
  traceId: string,
  status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 500 = 400,
  fields: Record<string, string> | null = null
): NextResponse<UniformErrorResponse> {
  const safeMessage = status >= 500 ? sanitizeServerErrorMessage(message) : message;
  const body: UniformErrorResponse = {
    success: false,
    error: {
      code,
      message: safeMessage,
      fields: fields ?? null,
    },
  };

  return NextResponse.json(body, {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Request-Id': traceId,
    },
  });
}

/**
 * Bangun respon sukses satu data sesuai Panduan API Bersama (Hal. 3)
 * Amplop: { success: true, data: { ... } }
 */
export function createSuccessResponse<T>(
  data: T,
  status: 200 | 201 = 200,
  traceId?: string
): NextResponse<UniformSuccessResponse<T>> {
  const body: UniformSuccessResponse<T> = {
    success: true,
    data,
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
  };
  if (traceId) {
    headers['X-Request-Id'] = traceId;
  }

  return NextResponse.json(body, { status, headers });
}

/**
 * Bangun respon sukses daftar data dengan meta pagination sesuai Panduan API Bersama (Hal. 3)
 * Amplop: { success: true, data: [ ... ], meta: { page, per_page, total, total_pages } }
 */
export function createPaginatedResponse<T>(
  data: T[],
  meta: PaginationMeta,
  status: 200 = 200,
  traceId?: string
): NextResponse<UniformSuccessResponse<T[]>> {
  const body: UniformSuccessResponse<T[]> = {
    success: true,
    data,
    meta,
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
  };
  if (traceId) {
    headers['X-Request-Id'] = traceId;
  }

  return NextResponse.json(body, { status, headers });
}
