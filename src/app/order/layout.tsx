import React from "react";
import { Truck } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { RouteAccessGuard } from "@/components/layout/RouteAccessGuard";
import { UnderConstructionView } from "@/components/common/UnderConstructionView";
import { isInvoiceOrderEnabled } from "@/lib/feature-flags";

export default function OrderLayout({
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
            moduleName="Order"
            icon={Truck}
            badgeLabel="Coming Soon • Menunggu Finalisasi Desain"
            description="Halaman pemantauan dan pembaruan progres pesanan sedang diselaraskan dengan desain Figma sebelum dibuka pada lingkungan pengembangan bersama."
            highlights={[
              "Daftar pesanan aktif yang terbentuk otomatis setelah invoice lunas",
              "Pembaruan progres pengerjaan satu arah (Baru, Diproses, Selesai)",
              "Pencatatan waktu perubahan status untuk pelacakan pesanan pelanggan",
            ]}
          />
        )}
      </RouteAccessGuard>
    </AppLayout>
  );
}
