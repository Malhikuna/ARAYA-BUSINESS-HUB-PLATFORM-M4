"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export interface ResponsiveTableScrollProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Pembungkus scroll horizontal tabel untuk Tablet/Desktop dengan indikator
 * bayangan tipis dinamis di sisi kanan (tampil hanya saat masih ada kolom tersembunyi)
 * serta penanda data-scrolled-left untuk elevasi kolom pertama yang sticky.
 */
export function ResponsiveTableScroll({
  children,
  className = "",
}: ResponsiveTableScrollProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollState, setScrollState] = useState({
    canScrollLeft: false,
    canScrollRight: false,
  });

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const nextLeft = el.scrollLeft > 2;
    const nextRight = maxScroll > 2 && el.scrollLeft < maxScroll - 2;
    setScrollState((prev) =>
      prev.canScrollLeft === nextLeft && prev.canScrollRight === nextRight
        ? prev
        : { canScrollLeft: nextLeft, canScrollRight: nextRight }
    );
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const frameId = window.requestAnimationFrame(updateScrollState);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateScrollState);
      observer.observe(el);
      if (el.firstElementChild) observer.observe(el.firstElementChild);
    }
    window.addEventListener("resize", updateScrollState);
    return () => {
      window.cancelAnimationFrame(frameId);
      observer?.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState]);

  return (
    <div
      data-scrolled-left={scrollState.canScrollLeft ? "true" : "false"}
      className={`relative ${className}`}
    >
      <div
        ref={scrollRef}
        onScroll={updateScrollState}
        className="w-full overflow-x-auto custom-scrollbar"
      >
        {children}
      </div>

      {/* Bayangan tipis sisi kanan sebagai petunjuk masih ada kolom lanjutan di Tablet */}
      {scrollState.canScrollRight && (
        <div
          aria-hidden="true"
          className="table-scroll-fade-right pointer-events-none absolute inset-y-0 right-0 w-8 z-15 transition-opacity duration-200"
        />
      )}
    </div>
  );
}
