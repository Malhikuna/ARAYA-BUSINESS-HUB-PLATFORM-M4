import React from "react";
import { Receipt, Truck } from "lucide-react";
import { UnderConstructionView } from "@/components/common/UnderConstructionView";

export interface ModuleComingSoonViewProps {
  module: "invoice" | "order";
}

export function ModuleComingSoonView({ module }: ModuleComingSoonViewProps) {
  if (module === "invoice") {
    return (
      <UnderConstructionView
        moduleName="Invoice"
        icon={Receipt}
        badgeLabel="Belum Diaktifkan"
        description="Halaman pengelolaan tagihan invoice dan status pelunasan sedang dinonaktifkan sementara pada lingkungan ini."
        highlights={[
          "Daftar tagihan invoice & filter status pelunasan (Belum lunas / Lunas)",
          "Kode lacak 8 digit dan pengiriman ringkasan tagihan via WhatsApp",
          "Sinkronisasi status lunas otomatis melalui notifikasi pembayaran Midtrans",
        ]}
      />
    );
  }

  return (
    <UnderConstructionView
      moduleName="Order"
      icon={Truck}
      badgeLabel="Belum Diaktifkan"
      description="Halaman pemantauan dan pembaruan progres pesanan sedang dinonaktifkan sementara pada lingkungan ini."
      highlights={[
        "Daftar pesanan aktif yang terbentuk otomatis setelah invoice lunas",
        "Pembaruan progres pengerjaan satu arah (Baru, Diproses, Selesai)",
        "Pencatatan waktu perubahan status untuk pelacakan pesanan pelanggan",
      ]}
    />
  );
}
