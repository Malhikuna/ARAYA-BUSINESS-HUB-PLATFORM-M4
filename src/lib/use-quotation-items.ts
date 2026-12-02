"use client";

import { useState, useMemo } from "react";
import { QuotationFormItem } from "@/types/quotation";
import { ProductItem } from "@/types/product";
import { PermintaanItem } from "@/types/permintaan";
import {
  parsePriceRupiah,
  DEFAULT_PPN_RATE,
  calculateQuotationTaxSummary,
} from "@/lib/quotation-helpers";
import { MAX_QUOTATION_ITEM_QUANTITY } from "@/lib/quotation-form-validation";

/**
 * Hook untuk mengelola state daftar item jasa pada formulir penawaran.
 * Mendukung kalkulasi PPN per baris (Round-Half-Up) dengan default PPN 11% (TC-M4US2-06).
 */
export function useQuotationItems(
  permintaanData: PermintaanItem | null,
  products: ProductItem[],
  onItemChange?: () => void,
  taxRate = DEFAULT_PPN_RATE
) {
  const [items, setItems] = useState<QuotationFormItem[]>(() => {
    if (permintaanData) {
      const matched = products.find(
        (p) =>
          p.category === "Jasa" &&
          p.status === "Aktif" &&
          (p.sku.toLowerCase() === permintaanData.serviceCode.toLowerCase() ||
            p.name.toLowerCase() === permintaanData.serviceName.toLowerCase())
      );
      const unitPrice = matched ? parsePriceRupiah(matched.price) : 0;
      const unitLabel = matched?.unit ? `per ${matched.unit.toLowerCase()}` : "per paket";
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
        unit: "per bulan",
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
            ? { ...item, product_service_id: "", name: "", unit_price: 0, subtotal: 0, unit: "per bulan" }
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
          unit: selected.unit ? `per ${selected.unit.toLowerCase()}` : "per bulan",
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
