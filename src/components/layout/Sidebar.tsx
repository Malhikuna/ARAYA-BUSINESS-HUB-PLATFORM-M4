"use client";

import React, { useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Users,
  ClipboardList,
  FileText,
  Receipt,
  Truck,
  Package,
  Wrench,
  Lock,
  X,
} from "lucide-react";
import { useDevRole } from "@/lib/auth/dev-role";
import { isInvoiceOrderEnabled } from "@/lib/feature-flags";
import {
  getVisibleSidebarMenus,
  SidebarMenuItemSpec,
} from "@/lib/auth/navigation-access";
import {
  subscribePermintaanStorage,
  getSyncedNewPermintaanCount,
  getServerNewPermintaanCount,
  hasCachedDbPermintaan,
  savePermintaanToStorage,
  formatBadgeCount,
} from "@/lib/data/mock-permintaan";
import { fetchServiceRequestsFromApi } from "@/lib/data/service-requests-api";

export interface SidebarProps {
  isOpen?: boolean;
  isDesktopOpen?: boolean;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({
  isOpen = true,
  isDesktopOpen,
  isMobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const { activeRole, tipeUsaha } = useDevRole();
  const newPermintaanCount = useSyncExternalStore(
    subscribePermintaanStorage,
    getSyncedNewPermintaanCount,
    getServerNewPermintaanCount
  );
  const badgeLabel = formatBadgeCount(newPermintaanCount);

  // Sinkronkan jumlah permintaan aktual dari DB untuk badge sidebar Partner Jasa di halaman mana pun
  useEffect(() => {
    if (activeRole !== "PARTNER_SERVICE" || hasCachedDbPermintaan()) return;
    let active = true;
    fetchServiceRequestsFromApi().then((res) => {
      if (active && res.ok) {
        savePermintaanToStorage(res.items);
      }
    });
    return () => {
      active = false;
    };
  }, [activeRole]);

  const desktopOpen = isDesktopOpen !== undefined ? isDesktopOpen : isOpen;
  const mobileOpen = isMobileOpen !== undefined ? isMobileOpen : false;

  const prevPathname = useRef(pathname);
  useEffect(() => {
    if (prevPathname.current !== pathname) {
      prevPathname.current = pathname;
      onCloseMobile?.();
    }
  }, [pathname, onCloseMobile]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const filteredMenuItems = getVisibleSidebarMenus(activeRole, tipeUsaha);
  const invoiceOrderUnlocked = isInvoiceOrderEnabled();

  const resolveMenuIcon = (item: SidebarMenuItemSpec): React.ElementType => {
    if (item.iconKey === "catalog") {
      if (activeRole === "PARTNER_PRODUCT" || tipeUsaha === "produk") return Package;
      if (activeRole === "PARTNER_SERVICE" || tipeUsaha === "jasa") return Wrench;
      return BookOpen;
    }
    if (item.iconKey === "users") return Users;
    if (item.iconKey === "clipboard") return ClipboardList;
    if (item.iconKey === "file") return FileText;
    if (item.iconKey === "receipt") return Receipt;
    return Truck;
  };

  const renderMenuContent = (isMobileDrawer = false) => (
    <>
      {isMobileDrawer && (
        <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-100">
          <span className="font-heading font-bold text-sm text-slate-800">Menu Navigasi</span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu sidebar"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
            suppressHydrationWarning
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      <div className="text-xs font-semibold text-slate-600 px-3 py-2 whitespace-nowrap">
        Penjualan
      </div>
      <nav aria-label="Menu modul penjualan" className="space-y-1 mt-1 text-sm">
        {filteredMenuItems.map((item) => {
          const Icon = resolveMenuIcon(item);
          const isActive = item.matchPrefix
            ? pathname.startsWith(item.matchPrefix)
            : pathname === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={isMobileDrawer ? onCloseMobile : undefined}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl whitespace-nowrap transition-colors ${
                isActive
                  ? "bg-[#eef4ff] text-[#19376d] font-semibold"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? "text-[#19376d]" : "text-slate-500"
                }`}
              />
              <span>{item.name}</span>
              {item.href === "/permintaan" && badgeLabel && (
                <span
                  className={`ml-auto px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    isActive
                      ? "bg-[#19376d] text-white"
                      : "bg-[#d5f0f6] text-[#0f5368]"
                  }`}
                >
                  {badgeLabel}
                </span>
              )}
              {!invoiceOrderUnlocked &&
                (item.href === "/invoice" || item.href === "/order") && (
                  <span
                    title="Halaman ini belum diaktifkan pada lingkungan ini"
                    className={`ml-auto inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                      isActive
                        ? "bg-[#19376d]/10 text-[#19376d]"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                    <span>Segera</span>
                  </span>
                )}
            </Link>
          );
        })}
      </nav>
    </>
  );

  return (
    <>
      {/* Desktop Collapsible Sticky Sidebar (>= 1024px / lg:) */}
      <aside
        aria-hidden={!desktopOpen}
        style={{ height: "calc(100vh - 3.5rem)" }}
        className={`bg-white shrink-0 hidden lg:block print:hidden sticky top-14 self-start overflow-y-auto custom-scrollbar transition-[width,border-color] duration-300 ease-in-out ${
          desktopOpen
            ? "w-60 border-r border-slate-200/90"
            : "w-0 border-r-0 overflow-hidden"
        }`}
      >
        <div
          className={`w-full p-4 transition-[transform,opacity] duration-300 ease-in-out ${
            desktopOpen
              ? "translate-x-0 opacity-100"
              : "-translate-x-4 opacity-0 pointer-events-none"
          }`}
        >
          {renderMenuContent(false)}
        </div>
      </aside>

      {/* HP & Tablet Overlay Drawer (< 1024px) */}
      <div
        aria-hidden="true"
        onClick={onCloseMobile}
        className={`fixed inset-0 top-14 bg-slate-900/25 z-20 lg:hidden print:hidden transition-opacity duration-300 ${
          mobileOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      />
      <aside
        aria-hidden={!mobileOpen}
        className={`fixed top-14 bottom-0 left-0 z-30 w-60 bg-white border-r border-slate-200/90 p-4 shadow-lg lg:hidden print:hidden transition-transform duration-300 ease-in-out ${
          mobileOpen ? "translate-x-0 pointer-events-auto" : "-translate-x-full pointer-events-none"
        }`}
      >
        {renderMenuContent(true)}
      </aside>
    </>
  );
}
