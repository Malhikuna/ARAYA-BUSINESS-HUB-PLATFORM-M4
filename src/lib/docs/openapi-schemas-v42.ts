export const openapiSchemasV42 = {
  LoginRequest: {
    type: "object",
    required: ["email", "password"],
    properties: {
      email: { type: "string", format: "email", example: "partner.jasa@araya.test" },
      password: { type: "string", format: "password", example: "Password123!" },
    },
  },
  LoginResponse: {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", example: true },
      data: {
        type: "object",
        properties: {
          access_token: { type: "string" },
          token_type: { type: "string", example: "Bearer" },
          user: { type: "object" },
        },
      },
    },
  },
  AuthMeResponse: {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", example: true },
      data: {
        type: "object",
        properties: {
          id: { type: "string" },
          email: { type: "string" },
          role: { type: "string", example: "PARTNER_SERVICE" },
          partner_id: { type: "string", nullable: true },
          tipe_usaha: { type: "string", nullable: true, example: "JASA" },
        },
      },
    },
  },
  VerifiedPartnerItem: {
    type: "object",
    properties: {
      partner_id: { type: "string" },
      nama_usaha: { type: "string", example: "Bengkel Digital Nusantara" },
      tipe_usaha: { type: "string", enum: ["PRODUK", "JASA"] },
      status: { type: "string", example: "terverifikasi" },
    },
  },
  ProductUpsertRequest: {
    type: "object",
    required: ["name", "price", "unit"],
    properties: {
      name: { type: "string", example: "Jasa Audit Keamanan Web" },
      price: { type: "integer", example: 2500000 },
      tax_rate: { type: "integer", default: 0 },
      unit: { type: "string", default: "paket" },
      description: { type: "string", nullable: true },
    },
  },
  CustomerItem: {
    type: "object",
    properties: {
      id: { type: "string", format: "uuid" },
      name: { type: "string", example: "Budi Santoso" },
      email: { type: "string", nullable: true, example: "budi@example.com" },
      phone: { type: "string", example: "+6281234567890" },
    },
  },
  CustomerUpsertRequest: {
    type: "object",
    required: ["name", "phone"],
    properties: {
      name: { type: "string", example: "Budi Santoso" },
      email: { type: "string", nullable: true, example: "budi@example.com" },
      phone: { type: "string", example: "+6281234567890" },
    },
  },
  ServiceRequestCreateRequest: {
    type: "object",
    required: ["partner_id", "customer_name", "customer_phone", "title"],
    properties: {
      partner_id: { type: "string", example: "12" },
      customer_name: { type: "string", example: "Siti Aminah" },
      customer_phone: { type: "string", example: "+6281234567890" },
      customer_email: { type: "string", nullable: true },
      product_service_id: { type: "string", format: "uuid", nullable: true },
      title: { type: "string", example: "Permintaan Jasa Desain Interior" },
      notes: { type: "string", nullable: true },
    },
  },
  InvoiceItemSummary: {
    type: "object",
    properties: {
      id: { type: "string", format: "uuid" },
      invoice_no: { type: "string", example: "INV-202612-0001" },
      tracking_code: { type: "string", example: "A9K3M2P8" },
      status: { type: "string", enum: ["belum_lunas", "lunas"] },
      total_amount: { type: "integer", example: 185000 },
    },
  },
  InvoiceListResponse: {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", example: true },
      data: { type: "array", items: { $ref: "#/components/schemas/InvoiceItemSummary" } },
      meta: { $ref: "#/components/schemas/PaginationMeta" },
    },
  },
  OrderStatusUpdateRequest: {
    type: "object",
    required: ["status"],
    properties: {
      status: { type: "string", enum: ["baru", "diproses", "selesai"], example: "diproses" },
    },
  },
  CheckoutRequest: {
    type: "object",
    required: ["partner_id", "customer_name", "customer_phone", "items"],
    properties: {
      partner_id: { type: "string", example: "12" },
      customer_name: { type: "string", example: "Andi Wijaya" },
      customer_phone: { type: "string", example: "+6281234567890" },
      items: {
        type: "array",
        items: {
          type: "object",
          required: ["product_id", "qty"],
          properties: {
            product_id: { type: "string", format: "uuid" },
            qty: { type: "integer", minimum: 1, example: 2 },
          },
        },
      },
    },
  },
  TrackingResponse: {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", example: true },
      data: {
        type: "object",
        properties: {
          tracking_code: { type: "string", example: "A9K3M2P8" },
          invoice_no: { type: "string", example: "INV-202612-0001" },
          invoice_status: { type: "string", enum: ["belum_lunas", "lunas"] },
          order_no: { type: "string", nullable: true, example: "ORD-202612-0001" },
          order_status: { type: "string", nullable: true, enum: ["baru", "diproses", "selesai"] },
          total_amount: { type: "integer", example: 185000 },
        },
      },
    },
  },
};
