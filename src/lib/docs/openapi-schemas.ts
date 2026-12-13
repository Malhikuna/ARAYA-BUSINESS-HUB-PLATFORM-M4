export const openapiSchemas = {
  Error: {
    type: "object",
    required: ["success", "error"],
    properties: {
      success: { type: "boolean", example: false },
      error: {
        type: "object",
        required: ["code", "message"],
        properties: {
          code: {
            type: "string",
            example: "ITEMS_EMPTY",
            description: "Kode galat dalam format HURUF_BESAR_DENGAN_GARIS_BAWAH",
          },
          message: {
            type: "string",
            example: "Data belum lengkap atau tidak valid.",
            description: "Pesan galat dalam bahasa Indonesia sesuai Acceptance Criteria",
          },
          fields: {
            type: "object",
            nullable: true,
            additionalProperties: { type: "string" },
            example: { quantity: "Jumlah kosong atau <= 0" },
            description: "Peta galat validasi per field (hanya ada pada kode status 422)",
          },
        },
      },
    },
  },
  PaginationMeta: {
    type: "object",
    required: ["page", "per_page", "total", "total_pages"],
    properties: {
      page: { type: "integer", example: 1 },
      per_page: { type: "integer", example: 20 },
      total: { type: "integer", example: 57 },
      total_pages: { type: "integer", example: 3 },
    },
  },
  OrderCartItem: {
    type: "object",
    required: ["product_id", "qty"],
    properties: {
      product_id: { type: "integer", example: 31, description: "ID produk dari master Modul 4" },
      qty: { type: "integer", minimum: 1, example: 2 },
    },
  },
  OrderCreateRequest: {
    type: "object",
    required: ["customer_id", "source", "items"],
    properties: {
      customer_id: { type: "integer", example: 17, description: "ID pelanggan dari master pelanggan Modul 4" },
      source: { type: "string", example: "website" },
      items: {
        type: "array",
        items: { $ref: "#/components/schemas/OrderCartItem" },
      },
    },
  },
  OrderResponseData: {
    type: "object",
    required: ["id", "order_no", "status", "total_amount"],
    properties: {
      id: { type: "integer", example: 125 },
      order_no: { type: "string", example: "ORD-20261028-0007" },
      status: { type: "string", example: "baru" },
      total_amount: {
        type: "integer",
        example: 185000,
        description: "Nominal uang dalam bilangan bulat rupiah tanpa titik dan desimal",
      },
    },
  },
  OrderResponse: {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", example: true },
      data: { $ref: "#/components/schemas/OrderResponseData" },
    },
  },
  ProductItem: {
    type: "object",
    required: ["id", "sku", "name", "price", "tax_rate", "is_active"],
    properties: {
      id: { type: "integer", example: 31 },
      sku: { type: "string", example: "PRD-202611-0001" },
      name: { type: "string", example: "Kaos Unpas Size M" },
      price: { type: "integer", example: 75000, description: "Harga jual acuan dalam rupiah bulat" },
      tax_rate: { type: "integer", example: 0, description: "Persentase pajak (0 sesuai v4.2)" },
      unit: { type: "string", example: "pcs" },
      is_active: { type: "boolean", example: true },
      partner_id: { type: "string", nullable: true, example: "00000000-0000-4000-8000-000000000002" },
      unit_usaha_id: { type: "integer", nullable: true, example: 3 },
    },
  },
  ProductListResponse: {
    type: "object",
    required: ["success", "data", "meta"],
    properties: {
      success: { type: "boolean", example: true },
      data: {
        type: "array",
        items: { $ref: "#/components/schemas/ProductItem" },
      },
      meta: { $ref: "#/components/schemas/PaginationMeta" },
    },
  },
  DashboardSummaryData: {
    type: "object",
    required: ["total_sales", "total_orders", "total_invoices_paid", "total_invoices_pending"],
    properties: {
      total_sales: { type: "integer", example: 185000 },
      total_orders: { type: "integer", example: 1 },
      total_invoices_paid: { type: "integer", example: 1 },
      total_invoices_pending: { type: "integer", example: 0 },
    },
  },
  DashboardSummaryResponse: {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", example: true },
      data: { $ref: "#/components/schemas/DashboardSummaryData" },
    },
  },
  QuotationItem: {
    type: "object",
    required: ["product_id", "qty", "unit_price"],
    properties: {
      product_id: { type: "integer", example: 31 },
      qty: { type: "integer", example: 2 },
      unit_price: { type: "integer", example: 75000 },
      discount: { type: "integer", example: 0 },
    },
  },
  QuotationCreateRequest: {
    type: "object",
    required: ["customer_id", "items"],
    properties: {
      customer_id: { type: "integer", example: 17 },
      notes: { type: "string", nullable: true, example: "Penawaran layanan jasa" },
      items: {
        type: "array",
        items: { $ref: "#/components/schemas/QuotationItem" },
      },
    },
  },
  QuotationData: {
    type: "object",
    required: ["id", "quotation_no", "customer_id", "status", "total_amount"],
    properties: {
      id: { type: "integer", example: 12 },
      quotation_no: { type: "string", example: "PNW-202611-0001" },
      customer_id: { type: "integer", example: 17 },
      status: { type: "string", example: "disetujui" },
      total_amount: { type: "integer", example: 185000 },
    },
  },
  QuotationResponse: {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", example: true },
      data: { $ref: "#/components/schemas/QuotationData" },
    },
  },
  ConvertInvoiceData: {
    type: "object",
    required: ["id", "invoice_no", "quotation_id", "status", "total_amount"],
    properties: {
      id: { type: "integer", example: 89 },
      invoice_no: { type: "string", example: "INV-202611-0001" },
      quotation_id: { type: "integer", example: 12 },
      status: { type: "string", example: "belum_lunas" },
      total_amount: { type: "integer", example: 185000 },
    },
  },
  ConvertInvoiceResponse: {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", example: true },
      data: { $ref: "#/components/schemas/ConvertInvoiceData" },
    },
  },
  PaymentData: {
    type: "object",
    required: ["payment_id", "invoice_id", "provider", "amount", "status", "snap_token", "redirect_url"],
    properties: {
      payment_id: { type: "integer", example: 55 },
      invoice_id: { type: "integer", example: 89 },
      provider: { type: "string", example: "midtrans" },
      amount: { type: "integer", example: 185000 },
      status: { type: "string", example: "pending" },
      snap_token: { type: "string", example: "66e4fa55-fdac-4ef9-91b5-733b97d1b862" },
      redirect_url: { type: "string", example: "https://app.sandbox.midtrans.com/snap/v4/redirection/66e4fa55" },
    },
  },
  PaymentResponse: {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", example: true },
      data: { $ref: "#/components/schemas/PaymentData" },
    },
  },
  EventPayload: {
    type: "object",
    required: ["event_id", "event_type", "source_module", "occurred_at", "recipient_role", "payload"],
    properties: {
      event_id: { type: "string", format: "uuid", example: "6f1c2b9e-0d4a-4f7b-9a51-1e2c3d4f5a6b" },
      event_type: { type: "string", example: "order.paid" },
      source_module: { type: "string", example: "M4" },
      occurred_at: { type: "string", format: "date-time", example: "2026-10-28T10:05:12+07:00" },
      recipient_role: { type: "string", nullable: true, example: null },
      payload: {
        type: "object",
        required: ["order_id", "order_no", "customer_id", "total_amount"],
        properties: {
          order_id: { type: "integer", example: 125 },
          order_no: { type: "string", example: "ORD-202611-0007" },
          customer_id: { type: "integer", example: 17 },
          total_amount: { type: "integer", example: 185000 },
        },
      },
    },
  },
};
