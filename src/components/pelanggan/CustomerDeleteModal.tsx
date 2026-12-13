import React from "react";
import { Customer } from "@/types/customer";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";
import { ConfirmationModal } from "@/components/common/ConfirmationModal";
import type { DevUserRole } from "@/lib/auth/dev-role";

export interface CustomerDeleteModalProps {
  customer: Customer | null;
  activeRole: DevUserRole;
  isDeleting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Modal konfirmasi penghapusan data pelanggan (adaptif Partner Produk vs Partner Jasa).
 */
export function CustomerDeleteModal({
  customer,
  activeRole,
  isDeleting = false,
  onCancel,
  onConfirm,
}: CustomerDeleteModalProps) {
  const description =
    activeRole === "PARTNER_PRODUCT"
      ? "Apakah Anda yakin ingin menghapus pelanggan ini? Data yang sudah memiliki riwayat tagihan atau pesanan tidak dapat dihapus."
      : activeRole === "PARTNER_SERVICE"
      ? "Apakah Anda yakin ingin menghapus pelanggan ini? Data yang telah dihapus tidak akan tampil lagi pada pemilihan pelanggan di dokumen penawaran baru."
      : "Apakah Anda yakin ingin menghapus data pelanggan ini dari daftar? Pelanggan yang memiliki riwayat transaksi tidak dapat dihapus.";

  return (
    <ConfirmationModal
      open={Boolean(customer)}
      title="Hapus data pelanggan?"
      subtitle="Konfirmasi penghapusan data dari daftar pelanggan"
      description={description}
      confirmLabel={isDeleting ? "Menghapus..." : "Ya, hapus"}
      confirmDisabled={isDeleting}
      variant="danger"
      onConfirm={onConfirm}
      onCancel={() => !isDeleting && onCancel()}
    >
      {customer && (
        <>
          <div className="flex items-start gap-3 min-w-0">
            <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 ${customer.avatarBg}`}>
              {customer.initials}
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div
                className="text-sm font-bold text-slate-900 truncate"
                title={customer.name}
              >
                {customer.name}
              </div>
              <div className="text-[11px] font-mono text-slate-500 truncate">
                {normalizeInitialIndonesianPhone(customer.phone)}
              </div>
              {customer.email?.trim() && customer.email.trim() !== "-" && (
                <div
                  className="text-[11px] font-mono text-slate-500 truncate"
                  title={customer.email.trim().toLowerCase()}
                >
                  {customer.email.trim().toLowerCase()}
                </div>
              )}
            </div>
          </div>
          {customer.address?.trim() && (
            <div
              className="pt-2 border-t border-slate-200/80 text-xs text-slate-600 leading-relaxed wrap-break-word [overflow-wrap:anywhere] line-clamp-2"
              title={customer.address.trim()}
            >
              {customer.address.trim()}
            </div>
          )}
        </>
      )}
    </ConfirmationModal>
  );
}
