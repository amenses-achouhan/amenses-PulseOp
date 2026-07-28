/*
  Warnings:

  - The values [ADMIN,MEMBER] on the enum `Role` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "Role_new" AS ENUM ('OWNER', 'MAINTAINER', 'DEVELOPER', 'VIEWER');
ALTER TABLE "public"."Invite" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "public"."TenantUser" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "TenantUser" ALTER COLUMN "role" TYPE "Role_new" USING ("role"::text::"Role_new");
ALTER TABLE "Invite" ALTER COLUMN "role" TYPE "Role_new" USING ("role"::text::"Role_new");
ALTER TYPE "Role" RENAME TO "Role_old";
ALTER TYPE "Role_new" RENAME TO "Role";
DROP TYPE "public"."Role_old";
COMMIT;

-- AlterTable
ALTER TABLE "Invite" ALTER COLUMN "role" DROP DEFAULT;

-- AlterTable
ALTER TABLE "TenantUser" ALTER COLUMN "role" DROP DEFAULT;
