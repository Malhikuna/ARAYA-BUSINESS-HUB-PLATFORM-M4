"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { isLocalThemeToggleEnabled } from "@/lib/feature-flags";
import "@/app/local-dark-mode.css";

type LocalTheme = "light" | "dark";

const LOCAL_THEME_STORAGE_KEY = "araya_local_theme";
const LOCAL_THEME_EVENT = "araya-local-theme-change";
let memoryTheme: LocalTheme | null = null;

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

function setLocalThemePreference(nextTheme: LocalTheme): void {
  memoryTheme = nextTheme;
  applyThemeClass(nextTheme === "dark");
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_THEME_STORAGE_KEY, nextTheme);
  } catch {
    // Abaikan jika storage diblokir browser; fallback memoryTheme tetap aktif
  }
  window.dispatchEvent(new Event(LOCAL_THEME_EVENT));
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
      onClick={() => setLocalThemePreference(nextTheme)}
      aria-label={isDark ? "Ubah ke Light Mode (lokal)" : "Ubah ke Dark Mode (lokal)"}
      aria-pressed={isDark}
      title={isDark ? "Aktif: Dark Mode lokal (klik untuk Light Mode)" : "Aktif: Light Mode lokal (klik untuk Dark Mode)"}
      className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border border-slate-200 bg-[#f0f4fa] hover:bg-slate-200/80 text-slate-700 text-xs font-semibold transition-colors cursor-pointer shrink-0"
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-amber-400 shrink-0" />
      ) : (
        <Moon className="w-4 h-4 text-[#19376d] shrink-0" />
      )}
      <span className="hidden md:inline">{isDark ? "Light" : "Dark"}</span>
    </button>
  );
}
