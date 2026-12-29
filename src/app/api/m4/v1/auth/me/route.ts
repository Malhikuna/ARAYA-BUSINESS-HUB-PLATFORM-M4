import { NextResponse } from 'next/server';
import { buildAuthMePayload } from '@/lib/auth/auth-me';
import { resolveRequestAuthUser } from '@/lib/auth/guard';

export async function GET(request: Request) {
  const { user, bearerToken, invalidToken } = await resolveRequestAuthUser(request);
  if (invalidToken || !user) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Pengguna tidak terotentikasi.',
          fields: null,
        },
      },
      { status: 401 }
    );
  }

  const data = await buildAuthMePayload(user, { bearerToken });

  return NextResponse.json({
    success: true,
    data,
  });
}
