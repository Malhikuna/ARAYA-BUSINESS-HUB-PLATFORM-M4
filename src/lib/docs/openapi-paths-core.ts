export const openapiCorePaths = {
  "/dashboard-summary": {
    get: {
      tags: ["Master & Dashboard"],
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
          content: { "application/json": { schema: { $ref: "#/components/schemas/DashboardSummaryResponse" } } },
        },
      },
    },
  },
  "/products": {
    get: {
      tags: ["Master & Dashboard"],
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
          content: { "application/json": { schema: { $ref: "#/components/schemas/ProductListResponse" } } },
        },
      },
    },
    post: {
      tags: ["Master & Dashboard"],
      summary: "Tambah produk/jasa baru (M4-US1)",
      operationId: "createProduct",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/ProductUpsertRequest" } } },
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
  "/products/{id}": {
    get: {
      tags: ["Master & Dashboard"],
      summary: "Detail produk/jasa by ID (M4-US1)",
      operationId: "getProductById",
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      responses: {
        "200": { description: "Detail produk berhasil diambil" },
        "404": { description: "Produk tidak ditemukan", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
    patch: {
      tags: ["Master & Dashboard"],
      summary: "Perbarui produk/jasa (M4-US1)",
      operationId: "updateProduct",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/ProductUpsertRequest" } } },
      },
      responses: {
        "200": { description: "Produk berhasil diperbarui" },
        "404": { description: "Produk tidak ditemukan", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
    delete: {
      tags: ["Master & Dashboard"],
      summary: "Nonaktifkan / hapus produk/jasa (M4-US1)",
      operationId: "deleteProduct",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      responses: {
        "200": { description: "Produk berhasil dihapus" },
        "409": { description: "Produk sudah terpakai pada transaksi", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
  "/customers": {
    get: {
      tags: ["Master & Dashboard"],
      summary: "Daftar pelanggan aktif (M4-US1)",
      operationId: "getCustomers",
      security: [{ bearerAuth: [] }],
      parameters: [
        { name: "q", in: "query", required: false, schema: { type: "string" } },
        { name: "page", in: "query", required: false, schema: { type: "integer", default: 1 } },
        { name: "per_page", in: "query", required: false, schema: { type: "integer", default: 20 } },
      ],
      responses: {
        "200": {
          description: "Daftar pelanggan berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  data: { type: "array", items: { $ref: "#/components/schemas/CustomerItem" } },
                },
              },
            },
          },
        },
      },
    },
    post: {
      tags: ["Master & Dashboard"],
      summary: "Registrasi pelanggan baru (M4-US1)",
      operationId: "createCustomer",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/CustomerUpsertRequest" } } },
      },
      responses: {
        "201": { description: "Pelanggan berhasil terdaftar" },
        "409": { description: "Nomor WhatsApp sudah terdaftar", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
  "/customers/{id}": {
    get: {
      tags: ["Master & Dashboard"],
      summary: "Detail pelanggan by ID (M4-US1)",
      operationId: "getCustomerById",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: {
        "200": { description: "Detail pelanggan berhasil diambil" },
        "404": { description: "Pelanggan tidak ditemukan", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
    patch: {
      tags: ["Master & Dashboard"],
      summary: "Perbarui data pelanggan (M4-US1)",
      operationId: "updateCustomer",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/CustomerUpsertRequest" } } },
      },
      responses: {
        "200": { description: "Pelanggan berhasil diperbarui" },
        "409": { description: "Nomor WhatsApp sudah terdaftar", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
    delete: {
      tags: ["Master & Dashboard"],
      summary: "Hapus data pelanggan (M4-US1)",
      operationId: "deleteCustomer",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: {
        "200": { description: "Pelanggan berhasil dihapus" },
        "409": { description: "Pelanggan memiliki transaksi terkait", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
};
