"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { isLocalThemeToggleEnabled } from "@/lib/feature-flags";
import "@/app/local-dark-mode.css";

type LocalTheme = "light" | "dark";

const LOCAL_THEME_STORAGE_KEY = "araya_local_theme";
const LOCAL_THEME_EVENT = "araya-local-theme-change";
const THEME_TRANSITION_CLASS = "local-theme-transitioning";
const THEME_INSTANT_CLASS = "local-theme-instant";
let memoryTheme: LocalTheme | null = null;
let transitionCleanupTimer: number | null = null;
let instantCleanupTimer: number | null = null;
let viewTransitionSeq = 0;

function subscribeLocalTheme(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === LOCAL_THEME_STORAGE_KEY) {
      memoryTheme = null;
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(LOCAL_THEME_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(LOCAL_THEME_EVENT, callback);
  };
}

function getLocalThemeSnapshot(): LocalTheme {
  if (typeof window === "undefined") return "light";
  if (memoryTheme) return memoryTheme;
  try {
    return window.localStorage.getItem(LOCAL_THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function getServerLocalThemeSnapshot(): LocalTheme {
  return "light";
}

function applyThemeClass(isDark: boolean): void {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("local-dark", isDark);
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Menerapkan pergantian tema secara serentak tanpa kedipan bertahap (HP, Tablet, Desktop):
 * - Memakai GPU View Transition cross-fade bila didukung browser.
 * - Fallback sinkronisasi transisi CSS singkat (~240ms) pada browser lainnya.
 */
function commitThemeChange(nextTheme: LocalTheme): void {
  const apply = () => {
    memoryTheme = nextTheme;
    applyThemeClass(nextTheme === "dark");
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(LOCAL_THEME_STORAGE_KEY, nextTheme);
      } catch {
        // Abaikan jika storage diblokir browser; fallback memoryTheme tetap aktif
      }
      window.dispatchEvent(new Event(LOCAL_THEME_EVENT));
    }
  };

  if (typeof document === "undefined" || typeof window === "undefined" || prefersReducedMotion()) {
    apply();
    return;
  }

  const root = document.documentElement;
  if (typeof document.startViewTransition === "function") {
    const seq = ++viewTransitionSeq;
    const clearInstant = () => {
      if (seq !== viewTransitionSeq) return;
      root.classList.remove(THEME_INSTANT_CLASS);
      if (instantCleanupTimer !== null) {
        window.clearTimeout(instantCleanupTimer);
        instantCleanupTimer = null;
      }
    };
    if (instantCleanupTimer !== null) {
      window.clearTimeout(instantCleanupTimer);
    }
    // Matikan transisi CSS elemen sesaat agar snapshot View Transition menangkap warna final 100% utuh
    root.classList.remove(THEME_TRANSITION_CLASS);
    root.classList.add(THEME_INSTANT_CLASS);
    instantCleanupTimer = window.setTimeout(clearInstant, 320);
    try {
      const transition = document.startViewTransition(() => {
        apply();
      });
      transition.ready.then(clearInstant, clearInstant);
      transition.finished.then(clearInstant, clearInstant);
      return;
    } catch {
      clearInstant();
      // Lanjut ke fallback transisi CSS sinkron bila startViewTransition gagal di konteks saat ini
    }
  }

  if (transitionCleanupTimer !== null) {
    window.clearTimeout(transitionCleanupTimer);
  }
  root.classList.add(THEME_TRANSITION_CLASS);
  apply();
  transitionCleanupTimer = window.setTimeout(() => {
    root.classList.remove(THEME_TRANSITION_CLASS);
    transitionCleanupTimer = null;
  }, 260);
}

/**
 * Tombol Dark/Light Mode khusus mesin dev lokal pada branch `test/*`.
 * Terkunci mati di branch non-`test/*` (seperti `develop`/`main`) dan di mesin tanpa `.env.local`.
 */
export function LocalThemeToggle() {
  const isEnabled = isLocalThemeToggleEnabled();
  const theme = useSyncExternalStore(
    subscribeLocalTheme,
    getLocalThemeSnapshot,
    getServerLocalThemeSnapshot
  );

  useEffect(() => {
    applyThemeClass(isEnabled && theme === "dark");
  }, [isEnabled, theme]);

  if (!isEnabled) return null;

  const isDark = theme === "dark";
  const nextTheme: LocalTheme = isDark ? "light" : "dark";

  return (
    <button
      type="button"
      onClick={() => commitThemeChange(nextTheme)}
      aria-label={isDark ? "Ubah ke Light Mode (lokal)" : "Ubah ke Dark Mode (lokal)"}
      aria-pressed={isDark}
      title={isDark ? "Aktif: Dark Mode lokal (klik untuk Light Mode)" : "Aktif: Light Mode lokal (klik untuk Dark Mode)"}
      className="inline-flex items-center justify-center gap-1.5 h-8 w-8 sm:h-9 sm:w-9 md:w-auto md:px-3 rounded-xl border border-slate-200 bg-[#f0f4fa] hover:bg-slate-200/80 text-slate-700 text-xs font-semibold transition-colors cursor-pointer shrink-0"
      suppressHydrationWarning
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4 text-[#19376d] shrink-0" aria-hidden="true" />
      )}
      <span className="hidden md:inline">{isDark ? "Light" : "Dark"}</span>
    </button>
  );
}
