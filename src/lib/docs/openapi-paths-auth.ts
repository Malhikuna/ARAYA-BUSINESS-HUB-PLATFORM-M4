export const openapiAuthPaths = {
  "/auth/login": {
    post: {
      tags: ["Auth & Partner"],
      summary: "Login pengguna via Modul 1 (Publik)",
      description: "Meneruskan kredensial email & password ke layanan autentikasi Modul 1 dan mengembalikan JWT token serta profil pengguna.",
      operationId: "loginWithM1",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/LoginRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "Login berhasil",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/LoginResponse" },
            },
          },
        },
        "401": {
          description: "Email atau kata sandi salah",
          content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
        },
        "422": {
          description: "Validasi input gagal",
          content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
        },
      },
    },
  },
  "/auth/logout": {
    post: {
      tags: ["Auth & Partner"],
      summary: "Logout sesi aktif",
      operationId: "logoutSession",
      security: [{ bearerAuth: [] }],
      responses: {
        "200": {
          description: "Logout berhasil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  data: { type: "object", properties: { logged_out: { type: "boolean", example: true } } },
                },
              },
            },
          },
        },
      },
    },
  },
  "/auth/me": {
    get: {
      tags: ["Auth & Partner"],
      summary: "Profil pengguna & partner aktif",
      description: "Mengambil identitas user dari JWT Modul 1 beserta profil partner (partner_id, tipe_usaha) bila role adalah Partner.",
      operationId: "getCurrentAuthUser",
      security: [{ bearerAuth: [] }],
      responses: {
        "200": {
          description: "Profil pengguna berhasil diambil",
          content: { "application/json": { schema: { $ref: "#/components/schemas/AuthMeResponse" } } },
        },
        "401": {
          description: "Token tidak valid atau kedaluwarsa",
          content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
        },
      },
    },
  },
  "/partners/verified": {
    get: {
      tags: ["Auth & Partner"],
      summary: "Daftar partner terverifikasi (sinkronisasi M3)",
      description: "Mengambil daftar partner berstatus terverifikasi dari adapter M3 / fallback lokal.",
      operationId: "getVerifiedPartners",
      parameters: [
        {
          name: "type",
          in: "query",
          required: false,
          schema: { type: "string", enum: ["PRODUK", "JASA"] },
          description: "Filter tipe usaha partner (opsional)",
        },
      ],
      responses: {
        "200": {
          description: "Daftar partner terverifikasi berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  data: {
                    type: "array",
                    items: { $ref: "#/components/schemas/VerifiedPartnerItem" },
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
