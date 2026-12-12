import React from "react";
import Link from "next/link";
import { ArrowRight, History, Check, ListChecks } from "lucide-react";
import { PermintaanItem } from "@/types/permintaan";
import { useDevRole } from "@/lib/auth/dev-role";
import {
  buildCreateQuotationHref,
  resolveLinkedQuotationLink,
} from "@/lib/data/service-requests-api";
import {
  formatPermintaanDateTimeWib,
  resolvePermintaanProgress,
} from "@/lib/data/service-requests-mappers";

export interface PermintaanDetailSidebarProps {
  item: PermintaanItem;
}

type StepState = "done" | "active" | "upcoming";

function formatOptionalTimestamp(iso?: string, fallback?: string): string | null {
  if (iso) {
    const formatted = formatPermintaanDateTimeWib(iso);
    if (formatted.date !== "-") return `${formatted.date}, ${formatted.time}`;
  }
  return fallback || null;
}

export function PermintaanDetailSidebar({ item }: PermintaanDetailSidebarProps) {
  const { profile } = useDevRole();
  const { isOffered, isSent, isApproved, hasInvoice, isInvoicePaid } = resolvePermintaanProgress(item);
  const linkedQuotation = resolveLinkedQuotationLink(item);
  const quoCode = linkedQuotation?.label;
  const quoPhrase = quoCode ? `Penawaran ${quoCode}` : "Penawaran terkait";
  const invPhrase = item.invoiceNumber ? `Invoice ${item.invoiceNumber}` : "Invoice terkait";

  const stepStatus = (done: boolean, active: boolean): StepState =>
    done ? "done" : active ? "active" : "upcoming";

  const steps: Array<{
    num: number;
    title: string;
    description: string;
    status: StepState;
    statusLabel?: "Selesai" | "Sedang berjalan";
  }> = [
    {
      num: 1,
      title: "Buat penawaran",
      description: isOffered
        ? `${quoPhrase} telah dibuat.`
        : "Buat draf penawaran harga sesuai kebutuhan customer.",
      status: stepStatus(isOffered, !isOffered),
      statusLabel: isOffered ? "Selesai" : "Sedang berjalan",
    },
    {
      num: 2,
      title: "Kirim ke WhatsApp",
      description: isSent
        ? `Proposal ${quoCode || "penawaran"} telah dikirimkan ke customer.`
        : "Dokumen penawaran dikirim langsung ke customer.",
      status: stepStatus(isSent, isOffered && !isSent),
      statusLabel: isSent ? "Selesai" : isOffered ? "Sedang berjalan" : undefined,
    },
    {
      num: 3,
      title: "Customer menyetujui",
      description: isApproved
        ? `${quoPhrase} telah disetujui dan siap ditagihkan.`
        : "Penawaran disepakati dan siap ditagihkan.",
      status: stepStatus(isApproved, isSent && !isApproved),
      statusLabel: isApproved ? "Selesai" : isSent ? "Sedang berjalan" : undefined,
    },
    {
      num: 4,
      title: "Invoice dibuat",
      description: hasInvoice
        ? `${invPhrase} telah diterbitkan (${isInvoicePaid ? "Lunas" : "Belum lunas"}).`
        : "Terbitkan tagihan penjualan resmi.",
      status: stepStatus(hasInvoice, isApproved && !hasInvoice),
      statusLabel: hasInvoice ? "Selesai" : isApproved ? "Sedang berjalan" : undefined,
    },
  ];

  const quoCreatedTime = formatOptionalTimestamp(item.quotationCreatedAt, `${item.date}, ${item.time}`);
  const quoSentTime = formatOptionalTimestamp(item.quotationSentAt);
  const quoApprovedTime = formatOptionalTimestamp(item.quotationApprovedAt);
  const invoiceCreatedTime = formatOptionalTimestamp(item.invoiceCreatedAt);

  const currentStatusMessage = hasInvoice
    ? `${invPhrase} telah diterbitkan (${isInvoicePaid ? "Lunas" : "menunggu pelunasan customer"}).`
    : isApproved
    ? `${quoPhrase} telah disetujui. Siap diterbitkan menjadi invoice resmi.`
    : isSent
    ? `Proposal ${quoCode || "penawaran"} telah dikirim ke WhatsApp customer, menunggu persetujuan.`
    : isOffered
    ? `Draf ${quoCode ? `penawaran ${quoCode}` : "penawaran"} siap ditinjau dan dikirim ke WhatsApp customer.`
    : `Menunggu penawaran harga dibuat oleh ${profile.name}.`;

  return (
    <div className="space-y-6">
      {/* Card 1: Langkah Berikutnya */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-100 space-y-5">
        <div className="pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 text-slate-900 font-heading font-bold text-sm">
            <ListChecks className="w-4 h-4 text-[#19376d] shrink-0" aria-hidden="true" />
            <h2>Langkah berikutnya</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Alur proses dari permintaan hingga invoice
          </p>
        </div>

        <div className="relative space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
          {steps.map((s) => {
            const isDone = s.status === "done";
            const isActive = s.status === "active";

            return (
              <div key={s.num} className="relative flex items-start gap-3">
                <span
                  className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ring-4 ring-white shrink-0 mt-0.5 ${
                    isDone || isActive
                      ? "bg-[#19376d] text-white"
                      : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {isDone ? <Check className="w-3 h-3" strokeWidth={3} /> : s.num}
                </span>

                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {s.title}
                    </span>
                    {s.statusLabel && (
                      <span
                        className={`shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-semibold leading-normal ${
                          s.statusLabel === "Selesai"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-[#eef4ff] text-[#19376d]"
                        }`}
                      >
                        {s.statusLabel}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {s.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {hasInvoice && item.invoiceId ? (
          <Link
            href={`/invoice/lihat/${encodeURIComponent(item.invoiceId)}`}
            className="w-full h-11 rounded-xl bg-[#eef4ff] hover:bg-[#dbeafe] text-[#19376d] border border-blue-200/80 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-2xs cursor-pointer"
          >
            <span>Lihat detail {invPhrase.toLowerCase()}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        ) : isOffered ? (
          <Link
            href={linkedQuotation?.href || "/penawaran"}
            className="w-full h-11 rounded-xl bg-[#eef4ff] hover:bg-[#dbeafe] text-[#19376d] border border-blue-200/80 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-2xs cursor-pointer"
          >
            <span>
              {linkedQuotation ? `Lihat detail penawaran ${linkedQuotation.label}` : "Lihat daftar penawaran"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        ) : (
          <Link
            href={buildCreateQuotationHref(item)}
            className="w-full h-11 rounded-xl bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer"
          >
            <span>Mulai buat penawaran sekarang</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </div>

      {/* Card 2: Riwayat Aktivitas */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-100 space-y-4">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-sm pb-3 border-b border-slate-100">
          <History className="w-4 h-4 text-[#19376d] shrink-0" aria-hidden="true" />
          <span>Riwayat aktivitas</span>
        </div>

        <div className="space-y-3.5 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-slate-800 font-semibold">
              <span className="w-2 h-2 rounded-full bg-[#0e7490] shrink-0" />
              <span>Permintaan diterima dari katalog customer</span>
            </div>
            <div className="pl-4 text-[11px] text-slate-500">
              {item.date}, {item.time}
            </div>
          </div>

          {isOffered && (
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-slate-800 font-semibold">
                <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                <span>{quoPhrase} dibuat</span>
              </div>
              {quoCreatedTime && (
                <div className="pl-4 text-[11px] text-slate-500">{quoCreatedTime}</div>
              )}
            </div>
          )}

          {isSent && (
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-slate-800 font-semibold">
                <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                <span>Proposal {quoCode || "penawaran"} dikirim ke WhatsApp</span>
              </div>
              {quoSentTime && (
                <div className="pl-4 text-[11px] text-slate-500">{quoSentTime}</div>
              )}
            </div>
          )}

          {isApproved && (
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-slate-800 font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span>{quoPhrase} disetujui customer</span>
              </div>
              {quoApprovedTime && (
                <div className="pl-4 text-[11px] text-slate-500">{quoApprovedTime}</div>
              )}
            </div>
          )}

          {hasInvoice && (
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-slate-800 font-semibold">
                <span className="w-2 h-2 rounded-full bg-teal-500 shrink-0" />
                <span>{invPhrase} diterbitkan</span>
              </div>
              {invoiceCreatedTime && (
                <div className="pl-4 text-[11px] text-slate-500">{invoiceCreatedTime}</div>
              )}
            </div>
          )}

          <div className="space-y-1">
            <div className="flex items-center gap-2 text-slate-800 font-semibold">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  hasInvoice || isApproved ? "bg-emerald-500" : isOffered ? "bg-blue-500" : "bg-amber-500"
                }`}
              />
              <span>Status saat ini</span>
            </div>
            <div className="pl-4 text-[11px] text-slate-600">{currentStatusMessage}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
