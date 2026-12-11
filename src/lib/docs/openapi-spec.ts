import { openapiSchemas } from "./openapi-schemas";
import { openapiCorePaths } from "./openapi-paths-core";
import { openapiWorkflowPaths } from "./openapi-paths-workflow";

/**
 * OpenAPI 3.0.3 Specification for Araya Business Hub - Modul 4 (Penawaran & Tagihan Penjualan)
 * Diselaraskan dengan PRD v4.2 & Panduan API Bersama v1.0.
 */
export const openapiSpec = {
  openapi: "3.0.3",
  info: {
    title: "API Modul M4 - Penjualan",
    description:
      "Spesifikasi resmi API dan Event komunikasi antarmodul untuk Modul 4 (Penawaran & Tagihan Penjualan) Araya Business Hub Platform.\n",
    version: "4.2.0",
  },
  servers: [
    {
      url: "/api/m4/v1",
      description: "Server Aktif (Otomatis sesuai origin saat ini)",
    },
    {
      url: "https://araya-business-hub-m4.vercel.app/api/m4/v1",
      description: "Server Production (Vercel)",
    },
    {
      url: "http://localhost:3000/api/m4/v1",
      description: "Lingkungan Pengembangan Lokal",
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Token JWT dari M1 (berlaku 8 jam)",
      },
      serviceKey: {
        type: "apiKey",
        in: "header",
        name: "X-Service-Key",
        description: "Kunci modul untuk komunikasi antarmodul tanpa pengguna",
      },
    },
    schemas: openapiSchemas,
  },
  paths: {
    ...openapiCorePaths,
    ...openapiWorkflowPaths,
  },
};
