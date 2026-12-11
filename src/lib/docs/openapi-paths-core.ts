export const openapiCorePaths = {
  "/orders": {
    post: {
      summary: "Buat order dari keranjang (Kontrak K-04, M5-US4)",
      description: "Menerima data pesanan checkout dari keranjang dan menerbitkan transaksi penjualan.",
      operationId: "createOrderFromCart",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/OrderCreateRequest" },
          },
        },
      },
      responses: {
        "201": {
          description: "Order berhasil terbentuk",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/OrderResponse" },
            },
          },
        },
        "401": {
          description: "Belum terautentikasi",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/Error" },
              example: {
                success: false,
                error: { code: "UNAUTHENTICATED", message: "Autentikasi diperlukan", fields: null },
              },
            },
          },
        },
        "409": {
          description: "Ada produk yang sudah tidak aktif",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/Error" },
              example: {
                success: false,
                error: { code: "PRODUCT_INACTIVE", message: "Ada produk yang sudah tidak aktif", fields: null },
              },
            },
          },
        },
        "422": {
          description: "Items kosong",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/Error" },
              example: {
                success: false,
                error: {
                  code: "ITEMS_EMPTY",
                  message: "Keranjang masih kosong",
                  fields: { items: "Daftar item tidak boleh kosong" },
                },
              },
            },
          },
        },
      },
    },
  },
  "/products": {
    get: {
      summary: "Data produk/jasa aktif (Kontrak K-05, M4-US1, M5-US1, M6-US1)",
      description: "Mengambil daftar katalog master produk/jasa aktif untuk etalase publik atau manajemen katalog.",
      operationId: "getActiveProducts",
      parameters: [
        { name: "q", in: "query", required: false, schema: { type: "string" }, description: "Kata kunci pencarian produk" },
        { name: "page", in: "query", required: false, schema: { type: "integer", default: 1 } },
        { name: "per_page", in: "query", required: false, schema: { type: "integer", default: 20 } },
        { name: "status", in: "query", required: false, schema: { type: "string", example: "aktif" } },
      ],
      responses: {
        "200": {
          description: "Daftar produk berhasil diambil",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ProductListResponse" },
            },
          },
        },
      },
    },
    post: {
      summary: "Tambah produk/jasa baru (M4-US1)",
      operationId: "createProduct",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["name", "price", "unit", "description"],
              properties: {
                name: { type: "string", example: "Kaos Unpas Size L" },
                price: { type: "integer", example: 75000 },
                tax_rate: { type: "integer", default: 0 },
                unit: { type: "string", default: "pcs" },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Produk berhasil ditambahkan",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  data: { $ref: "#/components/schemas/ProductItem" },
                },
              },
            },
          },
        },
      },
    },
  },
  "/dashboard-summary": {
    get: {
      summary: "Ringkasan untuk dashboard (Kontrak K-03, M2-US2, M2-US4)",
      description: "Endpoint ringkasan penjualan seragam untuk agregasi dashboard pimpinan.",
      operationId: "getDashboardSummary",
      security: [{ bearerAuth: [] }, { serviceKey: [] }],
      parameters: [
        { name: "from", in: "query", required: false, schema: { type: "string", format: "date" }, example: "2026-10-01" },
        { name: "to", in: "query", required: false, schema: { type: "string", format: "date" }, example: "2026-10-31" },
        { name: "unit_usaha_id", in: "query", required: false, schema: { type: "integer" }, example: 3 },
      ],
      responses: {
        "200": {
          description: "Ringkasan metrik penjualan berhasil diambil",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/DashboardSummaryResponse" },
            },
          },
        },
      },
    },
  },
};
