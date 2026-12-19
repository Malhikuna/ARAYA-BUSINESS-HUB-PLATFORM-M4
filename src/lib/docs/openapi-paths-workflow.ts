export const openapiWorkflowPaths = {
  "/service-requests": {
    get: {
      tags: ["Service Requests & Quotations"],
      summary: "Daftar permintaan jasa partner (M4-US3)",
      description: "Mengambil daftar permintaan jasa terisolasi per partner_id untuk Partner Jasa.",
      operationId: "getServiceRequests",
      security: [{ bearerAuth: [] }],
      parameters: [
        { name: "status", in: "query", required: false, schema: { type: "string", enum: ["baru", "sudah_ditawarkan"] } },
        { name: "search", in: "query", required: false, schema: { type: "string" } },
        { name: "page", in: "query", required: false, schema: { type: "integer", default: 1 } },
        { name: "limit", in: "query", required: false, schema: { type: "integer", default: 20 } },
      ],
      responses: {
        "200": { description: "Daftar permintaan jasa berhasil diambil" },
        "403": { description: "Hanya Partner Jasa yang diizinkan", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
    post: {
      tags: ["Service Requests & Quotations"],
      summary: "Terima permintaan jasa baru dari Modul 5 (M4-US3)",
      description: "Menerima pengajuan jasa dari Modul 5 (via X-Service-Key) atau Partner Jasa, lengkap dengan guard partner jasa & auto-upsert customer.",
      operationId: "createServiceRequest",
      security: [{ serviceKey: [] }, { bearerAuth: [] }],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/ServiceRequestCreateRequest" } } },
      },
      responses: {
        "201": { description: "Permintaan jasa berhasil disimpan" },
        "422": { description: "Data permintaan jasa tidak valid", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
  "/service-requests/{id}": {
    get: {
      tags: ["Service Requests & Quotations"],
      summary: "Detail permintaan jasa by ID (M4-US3)",
      operationId: "getServiceRequestById",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: {
        "200": { description: "Detail permintaan jasa berhasil diambil" },
        "404": { description: "Permintaan jasa tidak ditemukan", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
  "/service-requests/simulate": {
    post: {
      tags: ["Service Requests & Quotations"],
      summary: "Simulator permintaan jasa M5 (Dev/Testing only)",
      description: "Endpoint simulator pengajuan form jasa dari Modul 5. Dinonaktifkan saat NODE_ENV=production.",
      operationId: "simulateServiceRequest",
      security: [{ bearerAuth: [] }, { serviceKey: [] }],
      requestBody: {
        required: false,
        content: { "application/json": { schema: { $ref: "#/components/schemas/ServiceRequestCreateRequest" } } },
      },
      responses: {
        "201": { description: "Simulasi permintaan jasa berhasil dibuat" },
        "403": { description: "Dinonaktifkan pada produksi", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
  "/quotations": {
    get: {
      tags: ["Service Requests & Quotations"],
      summary: "Daftar penawaran penjualan (M4-US2)",
      operationId: "getQuotations",
      security: [{ bearerAuth: [] }],
      responses: {
        "200": {
          description: "Daftar penawaran berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  data: { type: "array", items: { $ref: "#/components/schemas/QuotationData" } },
                },
              },
            },
          },
        },
      },
    },
    post: {
      tags: ["Service Requests & Quotations"],
      summary: "Buat draf penawaran baru (M4-US2)",
      operationId: "createQuotation",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/QuotationCreateRequest" } } },
      },
      responses: {
        "201": {
          description: "Penawaran berhasil dibuat",
          content: { "application/json": { schema: { $ref: "#/components/schemas/QuotationResponse" } } },
        },
        "409": { description: "Permintaan jasa sudah memiliki penawaran aktif", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
  "/quotations/{id}": {
    get: {
      tags: ["Service Requests & Quotations"],
      summary: "Detail penawaran by ID (M4-US2)",
      operationId: "getQuotationById",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: {
        "200": { description: "Detail penawaran berhasil diambil" },
        "404": { description: "Penawaran tidak ditemukan", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
    put: {
      tags: ["Service Requests & Quotations"],
      summary: "Perbarui draf penawaran (M4-US2)",
      operationId: "updateQuotation",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/QuotationCreateRequest" } } },
      },
      responses: {
        "200": { description: "Penawaran berhasil diperbarui" },
      },
    },
  },
  "/quotations/{id}/send": {
    post: {
      tags: ["Service Requests & Quotations"],
      summary: "Kirim penawaran ke pelanggan via WhatsApp (alias v4.2)",
      operationId: "sendQuotation",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: {
        "200": { description: "Status penawaran berubah menjadi terkirim & link WA siap" },
      },
    },
  },
  "/quotations/{id}/send-whatsapp": {
    post: {
      tags: ["Service Requests & Quotations"],
      summary: "Kirim penawaran via WhatsApp (M4-US2)",
      operationId: "sendQuotationWhatsApp",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: {
        "200": { description: "Penawaran terkirim via WhatsApp" },
      },
    },
  },
  "/quotations/{id}/approve": {
    post: {
      tags: ["Service Requests & Quotations"],
      summary: "Tandai penawaran disetujui (M4-US2)",
      operationId: "approveQuotation",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: {
        "200": { description: "Penawaran berhasil ditandai disetujui" },
      },
    },
  },
  "/quotations/{id}/status": {
    patch: {
      tags: ["Service Requests & Quotations"],
      summary: "Ubah status penawaran (M4-US2)",
      operationId: "updateQuotationStatus",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["status"],
              properties: { status: { type: "string", enum: ["draf", "terkirim", "disetujui", "ditolak"] } },
            },
          },
        },
      },
      responses: {
        "200": { description: "Status penawaran berhasil diperbarui" },
      },
    },
  },
  "/quotations/{id}/convert": {
    post: {
      tags: ["Service Requests & Quotations"],
      summary: "Konversi penawaran ke tagihan invoice + order (M4-US2 / PRO-308)",
      description: "Mengonversi penawaran berstatus 'disetujui' menjadi invoice 'belum_lunas' berkode lacak 8 digit dan order berstatus 'baru'.",
      operationId: "convertQuotationToInvoice",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: {
        "201": {
          description: "Invoice & Order berhasil terbentuk dari penawaran",
          content: { "application/json": { schema: { $ref: "#/components/schemas/ConvertInvoiceResponse" } } },
        },
        "422": {
          description: "Penawaran belum disetujui sehingga tidak dapat dikonversi",
          content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
        },
      },
    },
  },
  "/quotations/{id}/pdf": {
    get: {
      tags: ["Service Requests & Quotations"],
      summary: "Unduh PDF penawaran (M4-US2)",
      operationId: "downloadQuotationPdf",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: {
        "200": {
          description: "File PDF penawaran",
          content: { "application/pdf": { schema: { type: "string", format: "binary" } } },
        },
      },
    },
  },
};
