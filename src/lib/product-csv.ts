import { ProductCategory, ProductItem, BusinessMode } from "@/types/product";

const CSV_CATEGORY_PATTERN = /^(produk|product|barang|jasa|service)$/i;

/**
 * Parser berkas CSV katalog produk & jasa (adaptif terhadap businessMode / BR-02).
 */
export function parseProductCsvContent(
  text: string,
  businessMode: BusinessMode = "Semua"
): { items: Omit<ProductItem, "id" | "createdAt">[]; error: string | null } {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) {
    return { items: [], error: "Berkas CSV kosong. Pastikan berkas memiliki baris data katalog." };
  }
  const dataLines = /nama|sku|kategori|harga/i.test(lines[0]) ? lines.slice(1) : lines;
  if (dataLines.length === 0) {
    return { items: [], error: "Berkas CSV tidak memiliki baris data selain baris judul/header." };
  }

  const items: Omit<ProductItem, "id" | "createdAt">[] = dataLines.slice(0, 50).map((line, index) => {
    const cols = line.split(/[;,]/).map((c) => c.trim().replace(/^"|"$/g, ""));
    const rawName = cols[0] || `Item Impor ${index + 1}`;
    const hasCategoryCol = businessMode === "Semua" || CSV_CATEGORY_PATTERN.test(cols[1] || "");

    const rawCat: ProductCategory =
      businessMode === "Produk"
        ? "Produk"
        : businessMode === "Jasa"
        ? "Jasa"
        : /^(produk|product|barang)$/i.test(cols[1] || "")
        ? "Produk"
        : "Jasa";

    const priceCol = hasCategoryCol ? cols[2] : cols[1];
    const descCol = hasCategoryCol ? cols[3] : cols[2];
    const digitsPrice = (priceCol || "500000").replace(/\D/g, "").slice(0, 15) || "500000";
    const rawDesc = descCol || `Item ${rawCat.toLowerCase()} hasil impor berkas katalog CSV.`;
    const prefix = rawCat === "Produk" ? "PRD" : "SRV";
    const code = rawName.replace(/[^a-zA-Z]/g, "").slice(0, 3).toUpperCase() || "IMP";

    let rawStock: number | undefined;
    let rawUnit: string;
    if (rawCat === "Produk") {
      const stockCol = hasCategoryCol ? cols[4] : cols[3];
      const unitCol = hasCategoryCol ? cols[5] : cols[4];
      rawStock = parseInt(stockCol || "10", 10) || 0;
      rawUnit = unitCol || "Unit";
    } else {
      rawStock = undefined;
      const legacyUnit = cols[5] || (cols[4] && !/^\d+$/.test(cols[4]) ? cols[4] : "");
      rawUnit = (hasCategoryCol ? legacyUnit : cols[3]) || "Paket";
    }

    return {
      sku: `${prefix}-${code}-${String(index + 1).padStart(2, "0")}`,
      name: rawName,
      category: rawCat,
      price: `${digitsPrice}.00`,
      description: rawDesc,
      status: "Aktif",
      stock: rawStock,
      unit: rawUnit,
    };
  });
  return { items, error: null };
}
