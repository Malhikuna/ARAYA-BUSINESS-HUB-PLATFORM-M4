export type PermintaanStatus = "Baru" | "Sudah ditawarkan";

export interface PermintaanItem {
  id: string; // UUID backend atau PMT-0007 (mock)
  requestNumber?: string; // Nomor dokumen resmi BR-12 (PMT-YYYYMM-XXXX)
  displayCode?: string; // Kode tampil di tabel/badge (PMT-YYYYMM-XXXX atau fallback SR-...)
  ticketId: string; // Nomor rujukan tampil di detail
  title: string;
  customerName: string;
  customerInitials: string;
  customerAvatarBg: string;
  customerId?: string;
  customerEmail?: string;
  whatsapp: string;
  productServiceId?: string; // UUID jasa diminati dari katalog Partner (K-06)
  serviceName: string;
  serviceCode: string;
  date: string; // "17 Nov 2026"
  time: string; // "09:12 WIB"
  status: PermintaanStatus;
  message: string;
  source: string; // "Katalog M5"
  scope: string; // "3 Cabang perusahaan"
  contactPerson: string; // "Budi Santoso"
  contactRole: string; // "Manajer Keuangan"
  industry: string; // "Sektor Industri Konsumsi · Terdaftar aktif sejak Jan 2026"
  createdAt: string; // ISO 8601
  quotationId?: string; // UUID penawaran terkait dari DB
  quotationNumber?: string; // e.g. "PNW-0004" atau "PNW-202611-0001"
  quotationStatus?: string; // "draf" | "terkirim" | "disetujui"
  quotationCreatedAt?: string; // ISO 8601 waktu penawaran dibuat
  quotationSentAt?: string; // ISO 8601 waktu penawaran dikirim via WhatsApp
  quotationApprovedAt?: string; // ISO 8601 waktu penawaran disetujui customer
  invoiceId?: string; // UUID invoice hasil konversi penawaran
  invoiceNumber?: string; // e.g. "INV-202611-0001"
  invoiceStatus?: string; // "UNPAID" | "PAID"
  invoiceCreatedAt?: string; // ISO 8601 waktu invoice diterbitkan
}
