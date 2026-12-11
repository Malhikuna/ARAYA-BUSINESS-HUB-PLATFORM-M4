"use client";

import { useState, useMemo, useEffect } from "react";
import { QuotationFormItem } from "@/types/quotation";
import { ProductItem } from "@/types/product";
import { PermintaanItem } from "@/types/permintaan";
import {
  parsePriceRupiah,
  DEFAULT_PPN_RATE,
  calculateQuotationTaxSummary,
} from "@/lib/quotation-helpers";
import { MAX_QUOTATION_ITEM_QUANTITY } from "@/lib/quotation-form-validation";

function findMatchedActiveService(
  permintaanData: PermintaanItem,
  products: ProductItem[]
): ProductItem | undefined {
  const activeServices = products.filter((p) => p.category === "Jasa" && p.status === "Aktif");
  if (permintaanData.productServiceId) {
    const byId = activeServices.find((p) => p.id === permintaanData.productServiceId);
    if (byId) return byId;
  }
  return activeServices.find(
    (p) =>
      (permintaanData.serviceCode &&
        p.sku.toLowerCase() === permintaanData.serviceCode.toLowerCase()) ||
      p.name.toLowerCase() === permintaanData.serviceName.toLowerCase()
  );
}

/**
 * Hook untuk mengelola state daftar item jasa pada formulir penawaran.
 * Mendukung kalkulasi Round-Half-Up per baris (default PPN 0% sesuai PRD v4.2).
 */
export function useQuotationItems(
  permintaanData: PermintaanItem | null,
  products: ProductItem[],
  onItemChange?: () => void,
  taxRate = DEFAULT_PPN_RATE
) {
  const [items, setItems] = useState<QuotationFormItem[]>(() => {
    if (permintaanData) {
      const matched = findMatchedActiveService(permintaanData, products);
      const unitPrice = matched ? parsePriceRupiah(matched.price) : 0;
      const unitLabel = matched?.unit?.trim() || "Paket";
      return [
        {
          product_service_id: matched?.id || "",
          name: matched?.name || permintaanData.serviceName || "",
          description: permintaanData.title,
          unit: unitLabel,
          quantity: 1,
          unit_price: unitPrice,
          subtotal: unitPrice,
          category: "Jasa",
        },
      ];
    }
    return [];
  });

  // Auto-prefill item jasa begitu katalog aktif dari DB selesai dimuat (M4-US2 AC-4)
  useEffect(() => {
    if (!permintaanData || products.length === 0) return;
    const matched = findMatchedActiveService(permintaanData, products);
    if (!matched) return;
    const timer = window.setTimeout(() => {
      setItems((prev) => {
        if (prev.length !== 1 || prev[0].product_service_id) return prev;
        const unitPrice = parsePriceRupiah(matched.price);
        const qty = prev[0].quantity || 1;
        return [
          {
            ...prev[0],
            product_service_id: matched.id,
            name: matched.name,
            unit: matched.unit?.trim() || "Paket",
            unit_price: unitPrice,
            subtotal: unitPrice * qty,
          },
        ];
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [permintaanData, products]);

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        product_service_id: "",
        name: "",
        description: "",
        quantity: 1,
        unit_price: 0,
        subtotal: 0,
        unit: "Paket",
        category: "Jasa",
      },
    ]);
    onItemChange?.();
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
    onItemChange?.();
  };

  const handleProductChange = (index: number, productId: string) => {
    const selected = products.find((p) => p.id === productId);
    if (!selected) {
      setItems((prev) =>
        prev.map((item, i) =>
          i === index
            ? { ...item, product_service_id: "", name: "", unit_price: 0, subtotal: 0, unit: "Paket" }
            : item
        )
      );
      return;
    }
    const priceNum = parsePriceRupiah(selected.price);

    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const qty = item.quantity || 1;
        return {
          ...item,
          product_service_id: selected.id,
          name: selected.name,
          unit_price: priceNum,
          subtotal: priceNum * qty,
          unit: selected.unit?.trim() || "Paket",
          category: selected.category,
        };
      })
    );
    onItemChange?.();
  };

  const handleDescriptionChange = (index: number, description: string) => {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, description } : item))
    );
  };

  const handleQuantityChange = (index: number, quantity: number) => {
    const safeQty = Number.isFinite(quantity)
      ? Math.min(MAX_QUOTATION_ITEM_QUANTITY, Math.max(0, Math.trunc(quantity)))
      : 0;
    setItems((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, quantity: safeQty, subtotal: item.unit_price * safeQty } : item
      )
    );
    onItemChange?.();
  };

  /**
   * Harga satuan dapat diubah bebas per penawaran sesuai negosiasi (UC-04 / PRD v4.2),
   * tidak mengubah harga acuan di katalog.
   */
  const handleUnitPriceChange = (index: number, unitPrice: number) => {
    const safePrice = Number.isFinite(unitPrice)
      ? Math.min(999_999_999_999, Math.max(0, Math.trunc(unitPrice)))
      : 0;
    setItems((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, unit_price: safePrice, subtotal: safePrice * item.quantity } : item
      )
    );
    onItemChange?.();
  };

  const { subtotal, taxAmount, totalAmount } = useMemo(
    () => calculateQuotationTaxSummary(items, taxRate),
    [items, taxRate]
  );

  return {
    items,
    setItems,
    handleAddItem,
    handleRemoveItem,
    handleProductChange,
    handleDescriptionChange,
    handleQuantityChange,
    handleUnitPriceChange,
    subtotal,
    taxAmount,
    totalAmount,
  };
}
