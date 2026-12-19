/**
 * Alias kompatibilitas `/api/v1/quotations/[id]/convert` menuju rute kanonis Modul 4 v4.2.
 * Menjamin seluruh guard RBAC (Partner Jasa), Prisma atomik, dan kode lacak 8 digit ditegakkan seragam.
 */
export { POST } from '@/app/api/m4/v1/quotations/[id]/convert/route';
