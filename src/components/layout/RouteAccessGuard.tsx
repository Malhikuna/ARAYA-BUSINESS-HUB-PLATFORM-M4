"use client";

import React, { Suspense, useEffect, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AccessRestrictedCard } from "@/components/common/AccessRestrictedCard";
import { useDevRole } from "@/lib/auth/dev-role";
import { canAccessRoute } from "@/lib/auth/navigation-access";

const emptySubscribe = () => () => {};

function useIsMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

function RouteAccessGuardInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const isMounted = useIsMounted();
  const { activeRole, tipeUsaha, profile } = useDevRole();

  const decision = canAccessRoute(activeRole, pathname, tipeUsaha);
  const isBlocked = isMounted && !decision.allowed;

  useEffect(() => {
    if (isBlocked) {
      try {
        sessionStorage.setItem(
          "araya_access_denied_title",
          decision.title || "Akses Dibatasi"
        );
        sessionStorage.setItem(
          "araya_access_denied_msg",
          decision.reason || "Anda tidak memiliki akses ke halaman ini"
        );
      } catch {
        /* ignore storage errors */
      }
      router.replace(decision.redirectTo);
    }
  }, [isBlocked, decision.redirectTo, decision.title, decision.reason, router]);

  if (!isMounted && !decision.allowed) {
    return (
      <div className="p-8 text-xs text-slate-400 text-center">
        Memeriksa akses halaman...
      </div>
    );
  }

  if (isBlocked) {
    const backLabel =
      activeRole === "PARTNER_PRODUCT"
        ? "Kembali ke Katalog Produk"
        : activeRole === "PARTNER_SERVICE"
        ? "Kembali ke Katalog Jasa"
        : "Kembali ke Katalog";
    return (
      <AccessRestrictedCard
        title={decision.title || "Akses Dibatasi"}
        description={decision.reason || "Anda tidak memiliki izin untuk mengakses halaman ini."}
        roleLabel={profile.roleLabel}
        backHref={decision.redirectTo}
        backLabel={backLabel}
      />
    );
  }

  return <>{children}</>;
}

/**
 * Guard halaman berbasis role & tipe_usaha Partner (M4-US1-AC3 / BR-13).
 * Dibungkus <Suspense> agar kompatibel dengan prerender Next.js 16 Cache Components pada rute dinamis [id].
 */
export function RouteAccessGuard({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-xs text-slate-400 text-center">
          Memuat halaman...
        </div>
      }
    >
      <RouteAccessGuardInner>{children}</RouteAccessGuardInner>
    </Suspense>
  );
}
