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
        badgeLabel="Coming Soon • Menunggu Finalisasi Desain"
        description="Halaman pengelolaan tagihan invoice dan status pelunasan sedang diselaraskan dengan desain Figma agar tampilan dan alur sepenuhnya seragam."
        highlights={[
          "Daftar tagihan invoice & filter status pelunasan (Belum lunas / Lunas)",
          "Pembuatan kode lacak 8 digit dan pengiriman ringkasan via WhatsApp",
          "Sinkronisasi status lunas otomatis melalui notifikasi Midtrans Sandbox",
        ]}
      />
    );
  }

  return (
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
  );
}
