export const openapiOrdersPaths = {
  "/invoices": {
    get: {
      tags: ["Invoices, Orders & Tracking"],
      summary: "Daftar tagihan invoice partner (M4-US3)",
      operationId: "getInvoices",
      security: [{ bearerAuth: [] }],
      parameters: [
        { name: "status", in: "query", required: false, schema: { type: "string", enum: ["belum_lunas", "lunas"] } },
        { name: "search", in: "query", required: false, schema: { type: "string" } },
        { name: "page", in: "query", required: false, schema: { type: "integer", default: 1 } },
        { name: "limit", in: "query", required: false, schema: { type: "integer", default: 20 } },
      ],
      responses: {
        "200": {
          description: "Daftar invoice berhasil diambil",
          content: { "application/json": { schema: { $ref: "#/components/schemas/InvoiceListResponse" } } },
        },
      },
    },
  },
  "/invoices/{id}": {
    get: {
      tags: ["Invoices, Orders & Tracking"],
      summary: "Detail tagihan invoice by ID (M4-US3)",
      operationId: "getInvoiceById",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: {
        "200": { description: "Detail invoice berhasil diambil" },
        "404": { description: "Invoice tidak ditemukan", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
  "/invoices/{id}/send": {
    post: {
      tags: ["Invoices, Orders & Tracking"],
      summary: "Kirim invoice & kode lacak ke WhatsApp pelanggan (M4-US3)",
      operationId: "sendInvoiceToCustomer",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: {
        "200": { description: "Tautan WhatsApp pengiriman invoice berhasil dibuat" },
      },
    },
  },
  "/orders": {
    get: {
      tags: ["Invoices, Orders & Tracking"],
      summary: "Daftar pesanan partner (M4-US5)",
      operationId: "getOrders",
      security: [{ bearerAuth: [] }],
      parameters: [
        { name: "status", in: "query", required: false, schema: { type: "string", enum: ["baru", "diproses", "selesai"] } },
        { name: "search", in: "query", required: false, schema: { type: "string" } },
        { name: "page", in: "query", required: false, schema: { type: "integer", default: 1 } },
        { name: "limit", in: "query", required: false, schema: { type: "integer", default: 20 } },
      ],
      responses: {
        "200": { description: "Daftar order berhasil diambil" },
      },
    },
    post: {
      tags: ["Invoices, Orders & Tracking"],
      summary: "Buat order dari keranjang (Kontrak K-04, M5-US4)",
      description: "Menerima data pesanan checkout dari keranjang dan menerbitkan transaksi penjualan.",
      operationId: "createOrderFromCart",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/OrderCreateRequest" } } },
      },
      responses: {
        "201": {
          description: "Order berhasil terbentuk",
          content: { "application/json": { schema: { $ref: "#/components/schemas/OrderResponse" } } },
        },
        "401": { description: "Belum terautentikasi", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
        "409": { description: "Ada produk yang sudah tidak aktif", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
        "422": { description: "Items kosong", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
  "/orders/{id}": {
    get: {
      tags: ["Invoices, Orders & Tracking"],
      summary: "Detail pesanan by ID (M4-US5)",
      operationId: "getOrderById",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: {
        "200": { description: "Detail order berhasil diambil" },
        "404": { description: "Order tidak ditemukan", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
  "/orders/{id}/status": {
    patch: {
      tags: ["Invoices, Orders & Tracking"],
      summary: "Perbarui status pesanan (M4-US5 / Aturan U-01)",
      description: "Mengubah status order partner (baru -> diproses -> selesai). Menolak transisi ke diproses jika invoice terkait belum berstatus lunas (U-01).",
      operationId: "updateOrderStatus",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/OrderStatusUpdateRequest" } } },
      },
      responses: {
        "200": { description: "Status order berhasil diperbarui" },
        "422": { description: "Transisi status tidak valid atau invoice belum lunas (U-01)", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
  "/checkouts": {
    post: {
      tags: ["Invoices, Orders & Tracking"],
      summary: "Checkout produk dari Modul 5 (M4-US4 / M5)",
      description: "Membuat Invoice + Order + kode lacak 8 digit untuk Partner Produk melalui X-Service-Key Modul 5.",
      operationId: "createCheckoutFromM5",
      security: [{ serviceKey: [] }],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/CheckoutRequest" } } },
      },
      responses: {
        "201": { description: "Checkout berhasil membentuk invoice & kode lacak" },
        "401": { description: "X-Service-Key diperlukan", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
        "403": { description: "Hanya Modul 5 dengan X-Service-Key yang diizinkan", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
  "/track/{kode}": {
    get: {
      tags: ["Invoices, Orders & Tracking"],
      summary: "Lacak status tagihan & pesanan by kode 8 digit (M5)",
      description: "Mengembalikan ringkasan status invoice, pembayaran, dan order tanpa data PII sensitif (dilindungi X-Service-Key & rate-limit).",
      operationId: "trackOrderByCode",
      security: [{ serviceKey: [] }],
      parameters: [{ name: "kode", in: "path", required: true, schema: { type: "string", example: "A9K3M2P8" } }],
      responses: {
        "200": { description: "Status tracking ditemukan", content: { "application/json": { schema: { $ref: "#/components/schemas/TrackingResponse" } } } },
        "404": { description: "Kode lacak tidak ditemukan", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
        "429": { description: "Terlalu banyak percobaan pelacakan", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
  "/track/{kode}/payments": {
    post: {
      tags: ["Invoices, Orders & Tracking"],
      summary: "Buat sesi pembayaran Midtrans Snap via kode lacak (M4-US4)",
      description: "Menerbitkan snap_token dan redirect_url Midtrans Sandbox untuk invoice berdasarkan kode lacak (X-Service-Key Modul 5).",
      operationId: "createPaymentByTrackingCode",
      security: [{ serviceKey: [] }],
      parameters: [{ name: "kode", in: "path", required: true, schema: { type: "string", example: "A9K3M2P8" } }],
      responses: {
        "201": { description: "Sesi pembayaran Midtrans berhasil dibuat", content: { "application/json": { schema: { $ref: "#/components/schemas/PaymentResponse" } } } },
        "429": { description: "Terlalu banyak percobaan pembayaran", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    },
  },
  "/webhooks/payments/midtrans": {
    post: {
      tags: ["Webhooks & Events"],
      summary: "Webhook notifikasi status pembayaran Midtrans (Publik)",
      description: "Endpoint publik tanpa bearer JWT. Diverifikasi dengan signature SHA-512 & idempotensi webhook_events.",
      operationId: "handleMidtransWebhook",
      responses: {
        "200": { description: "Notifikasi berhasil diproses" },
      },
    },
  },
  "/invoices/{invoice_id}/payments": {
    post: {
      tags: ["Webhooks & Events"],
      deprecated: true,
      summary: "[Kompatibilitas v1.0] Mulai transaksi pembayaran invoice (digantikan POST /track/{kode}/payments)",
      operationId: "createInvoicePayment",
      security: [{ bearerAuth: [] }],
      parameters: [{ name: "invoice_id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: {
        "201": {
          description: "Snap token dan URL pembayaran berhasil diterbitkan",
          content: { "application/json": { schema: { $ref: "#/components/schemas/PaymentResponse" } } },
        },
      },
    },
  },
  "/events": {
    post: {
      tags: ["Webhooks & Events"],
      deprecated: true,
      summary: "[Kompatibilitas Kontrak K-09] Event bus antarmodul (order.paid / order.cancelled)",
      operationId: "handleModuleEvent",
      security: [{ serviceKey: [] }],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/EventPayload" } } },
      },
      responses: {
        "200": { description: "Event diterima dan diproses" },
      },
    },
  },
};
