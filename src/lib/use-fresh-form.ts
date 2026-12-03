"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { useRouter } from "next/navigation";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Cache Components (Next.js 16 `<Activity>`) menyimpan state halaman yang ditinggalkan,
 * sehingga form "Tambah"/"Ubah" masih menyimpan isian dan pesan error lama saat dibuka kembali
 * lewat BackLink, sidebar, tombol Back browser, maupun router.push.
 * Cleanup `useLayoutEffect` otomatis terpanggil sinkron saat route disembunyikan oleh Activity,
 * sehingga `formKey` naik dan form selalu ter-reset bersih pada kunjungan berikutnya.
 */
export function useFreshForm() {
  const router = useRouter();
  const [formKey, setFormKey] = useState(0);

  useIsomorphicLayoutEffect(() => {
    return () => {
      setFormKey((key) => key + 1);
    };
  }, []);

  const leaveForm = (href: string) => {
    router.push(href);
    setFormKey((key) => key + 1);
  };

  return { formKey, leaveForm };
}
