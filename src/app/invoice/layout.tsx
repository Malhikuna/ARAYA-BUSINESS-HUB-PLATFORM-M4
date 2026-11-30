import React from "react";
import { Receipt } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { RouteAccessGuard } from "@/components/layout/RouteAccessGuard";
import { UnderConstructionView } from "@/components/common/UnderConstructionView";
import { isInvoiceOrderEnabled } from "@/lib/feature-flags";

export default function InvoiceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const isUnlocked = isInvoiceOrderEnabled();

  return (
    <AppLayout>
      <RouteAccessGuard>
        {isUnlocked ? (
          children
        ) : (
          <UnderConstructionView
            moduleName="Invoice"
            icon={Receipt}
            badgeLabel="Coming Soon • Menunggu Finalisasi Desain"
            description="Halaman pengelolaan tagihan invoice dan status pelunasan sedang diselaraskan dengan desain Figma agar tampilan dan alur sepenuhnya seragam."
            highlights={[
              "Daftar tagihan invoice & filter status pelunasan (Belum lunas / Lunas)",
              "Pembuatan kode lacak 8 digit dan pengiriman ringkasan via WhatsApp",
              "Sinkronisasi status lunas otomatis melalui notifikasi Midtrans Sandbox",
            ]}
          />
        )}
      </RouteAccessGuard>
    </AppLayout>
  );
}
