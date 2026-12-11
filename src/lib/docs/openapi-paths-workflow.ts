export const openapiWorkflowPaths = {
  "/quotations": {
    get: {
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
                  data: {
                    type: "array",
                    items: { $ref: "#/components/schemas/QuotationData" },
                  },
                },
              },
            },
          },
        },
      },
    },
    post: {
      summary: "Buat draf penawaran baru (M4-US2)",
      operationId: "createQuotation",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/QuotationCreateRequest" },
          },
        },
      },
      responses: {
        "201": {
          description: "Penawaran berhasil dibuat",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/QuotationResponse" },
            },
          },
        },
      },
    },
  },
  "/quotations/{id}/convert": {
    post: {
      summary: "Konversi penawaran ke tagihan invoice (M4-US2 / PRO-20)",
      description: "Mengonversi penawaran berstatus 'disetujui' menjadi invoice 'belum_lunas' berkode lacak 8 digit.",
      operationId: "convertQuotationToInvoice",
      security: [{ bearerAuth: [] }],
      parameters: [
        { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
      ],
      responses: {
        "201": {
          description: "Invoice berhasil terbentuk dari penawaran",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ConvertInvoiceResponse" },
            },
          },
        },
        "422": {
          description: "Penawaran belum disetujui sehingga tidak dapat dikonversi",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/Error" },
              example: {
                success: false,
                error: {
                  code: "QUOTATION_NOT_APPROVED",
                  message: "Penawaran belum disetujui dan tidak dapat dikonversi ke tagihan",
                  fields: null,
                },
              },
            },
          },
        },
      },
    },
  },
  "/invoices/{invoice_id}/payments": {
    post: {
      summary: "Mulai transaksi pembayaran invoice (Midtrans Sandbox Snap)",
      operationId: "createInvoicePayment",
      security: [{ bearerAuth: [] }],
      parameters: [
        { name: "invoice_id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
      ],
      responses: {
        "201": {
          description: "Snap token dan URL pembayaran berhasil diterbitkan",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/PaymentResponse" },
            },
          },
        },
      },
    },
  },
  "/webhooks/payments/midtrans": {
    post: {
      summary: "Webhook notifikasi status pembayaran Midtrans (Publik)",
      description: "Endpoint publik tanpa bearer JWT. Diverifikasi dengan signature SHA-512.",
      operationId: "handleMidtransWebhook",
      responses: {
        "200": {
          description: "Notifikasi berhasil diproses",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  data: {
                    type: "object",
                    properties: { received: { type: "boolean", example: true } },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  "/customers": {
    get: {
      summary: "Daftar pelanggan aktif (M4-US1)",
      operationId: "getCustomers",
      security: [{ bearerAuth: [] }],
      responses: {
        "200": {
          description: "Daftar pelanggan berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  data: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "string", format: "uuid" },
                        name: { type: "string", example: "Budi Santoso" },
                        email: { type: "string", nullable: true, example: "budi@example.com" },
                        phone: { type: "string", example: "+6281234567890" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    post: {
      summary: "Registrasi pelanggan baru (M4-US1)",
      operationId: "createCustomer",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["name", "phone"],
              properties: {
                name: { type: "string", example: "Budi Santoso" },
                email: { type: "string", nullable: true, example: "budi@example.com" },
                phone: { type: "string", example: "+6281234567890" },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Pelanggan berhasil terdaftar",
        },
      },
    },
  },
  "/events": {
    post: {
      summary: "Event bus antarmodul (Kontrak K-09, order.paid / order.cancelled)",
      description: "Mengirimkan atau menerima notifikasi status pesanan lunas antarmodul.",
      operationId: "handleModuleEvent",
      security: [{ serviceKey: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/EventPayload" },
          },
        },
      },
      responses: {
        "200": {
          description: "Event diterima dan diproses",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  data: {
                    type: "object",
                    properties: { received: { type: "boolean", example: true } },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};
