/*
  ═══════════════════════════════════════════════════════════════════════
  PARTIAL INDEX WARNING — These 3 indexes are NOT representable in
  Schema.prisma. Any future `prisma migrate dev` must have its generated
  SQL manually diffed before applying, or these WHERE clauses can silently
  Get dropped. If migration tool regenerates this file, the 3 CREATE
  UNIQUE INDEX. WHERE. Blocks at bottom must be re-verified.
  ═══════════════════════════════════════════════════════════════════════

  Warnings:

  - You are about to drop the `User` table. If table is not empty, all data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "tenant_role" AS ENUM ('OWNER', 'MAINTAINER', 'DEVELOPER', 'VIEWER');

-- CreateEnum
CREATE TYPE "invite_status" AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED');

-- CreateEnum
CREATE TYPE "integration_type" AS ENUM ('GITHUB', 'GITLAB', 'BITBUCKET');

-- CreateEnum
CREATE TYPE "integration_status" AS ENUM ('ACTIVE', 'DISCONNECTED', 'ERROR');

-- DropTable
DROP TABLE "User";

-- CreateTable
CREATE TABLE "plans" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "name" VARCHAR(50) NOT NULL,
 "price_monthly" INTEGER NOT NULL,
 "price_yearly" INTEGER NOT NULL,
 "max_users" INTEGER NOT NULL,
 "max_integrations" INTEGER NOT NULL,
 "features" JSONB NOT NULL DEFAULT '{}',
 "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_at" TIMESTAMPTZ(6) NOT NULL,

 CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenants" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "slug" VARCHAR(100) NOT NULL,
 "name" VARCHAR(255) NOT NULL,
 "plan_id" UUID NOT NULL,
 "deleted_at" TIMESTAMPTZ(6),
 "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_at" TIMESTAMPTZ(6) NOT NULL,

 CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "email" VARCHAR(255) NOT NULL,
 "password_hash" VARCHAR(255),
 "first_name" VARCHAR(100) NOT NULL,
 "last_name" VARCHAR(100) NOT NULL,
 "avatar_url" VARCHAR(500),
 "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_at" TIMESTAMPTZ(6) NOT NULL,

 CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_users" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "tenant_id" UUID NOT NULL,
 "user_id" UUID NOT NULL,
 "role" "tenant_role" NOT NULL DEFAULT 'VIEWER',
 "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_at" TIMESTAMPTZ(6) NOT NULL,

 CONSTRAINT "tenant_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invites" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "tenant_id" UUID NOT NULL,
 "email" VARCHAR(255) NOT NULL,
 "role" "tenant_role" NOT NULL DEFAULT 'VIEWER',
 "token" VARCHAR(255) NOT NULL,
 "status" "invite_status" NOT NULL DEFAULT 'PENDING',
 "invited_by_id" UUID,
 "expires_at" TIMESTAMPTZ(6) NOT NULL,
 "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_at" TIMESTAMPTZ(6) NOT NULL,

 CONSTRAINT "invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "tenant_id" UUID NOT NULL,
 "user_id" UUID NOT NULL,
 "token" VARCHAR(255) NOT NULL,
 "ip_address" VARCHAR(45),
 "user_agent" VARCHAR(500),
 "expires_at" TIMESTAMPTZ(6) NOT NULL,
 "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_at" TIMESTAMPTZ(6) NOT NULL,

 CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "tenant_id" UUID NOT NULL,
 "actor_id" UUID,
 "action" VARCHAR(100) NOT NULL,
 "entity" VARCHAR(100) NOT NULL,
 "entity_id" VARCHAR(255),
 "payload" JSONB,
 "ip_address" VARCHAR(45),
 "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

 CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integrations" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "tenant_id" UUID NOT NULL,
 "type" "integration_type" NOT NULL,
 "status" "integration_status" NOT NULL DEFAULT 'ACTIVE',
 "config" JSONB,
 "deleted_at" TIMESTAMPTZ(6),
 "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_at" TIMESTAMPTZ(6) NOT NULL,

 CONSTRAINT "integrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "github_installations" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(),
 "tenant_id" UUID NOT NULL,
 "integration_id" UUID NOT NULL,
 "installation_id" BIGINT NOT NULL,
 "account_name" VARCHAR(255) NOT NULL,
 "target_type" VARCHAR(50) NOT NULL,
 "permissions" JSONB NOT NULL DEFAULT '{}',
 "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_at" TIMESTAMPTZ(6) NOT NULL,

 CONSTRAINT "github_installations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "plans_name_key" ON "plans"("name");

-- CreateIndex
CREATE INDEX "tenants_slug_idx" ON "tenants"("slug");

-- CreateIndex
CREATE INDEX "tenants_plan_id_idx" ON "tenants"("plan_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "tenant_users_tenant_id_idx" ON "tenant_users"("tenant_id");

-- CreateIndex
CREATE INDEX "tenant_users_user_id_idx" ON "tenant_users"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_users_tenant_id_user_id_key" ON "tenant_users"("tenant_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "invites_token_key" ON "invites"("token");

-- CreateIndex
CREATE INDEX "invites_tenant_id_idx" ON "invites"("tenant_id");

-- CreateIndex
CREATE INDEX "invites_email_idx" ON "invites"("email");

-- CreateIndex
CREATE INDEX "invites_invited_by_id_idx" ON "invites"("invited_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_key" ON "sessions"("token");

-- CreateIndex
CREATE INDEX "sessions_tenant_id_idx" ON "sessions"("tenant_id");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "audit_logs_tenant_id_idx" ON "audit_logs"("tenant_id");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_idx" ON "audit_logs"("actor_id");

-- CreateIndex
CREATE INDEX "integrations_tenant_id_idx" ON "integrations"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "integrations_tenant_id_id_key" ON "integrations"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "github_installations_tenant_id_idx" ON "github_installations"("tenant_id");

-- CreateIndex
CREATE INDEX "github_installations_integration_id_idx" ON "github_installations"("integration_id");

-- AddForeignKey
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_users" ADD CONSTRAINT "tenant_users_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_users" ADD CONSTRAINT "tenant_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invites" ADD CONSTRAINT "invites_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invites" ADD CONSTRAINT "invites_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integrations" ADD CONSTRAINT "integrations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "github_installations" ADD CONSTRAINT "github_installations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "github_installations" ADD CONSTRAINT "github_installations_tenant_id_integration_id_fkey" FOREIGN KEY ("tenant_id", "integration_id") REFERENCES "integrations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ═══════════════════════════════════════════════════════════════════════
-- PARTIAL UNIQUE INDEXES (not representable in schema.prisma)
-- These must be manually re-verified after any `prisma migrate dev` run
-- that touches affected tables.
-- ═══════════════════════════════════════════════════════════════════════

-- Prevents duplicate pending invites for same tenant+email while
-- still allowing new invite once old one is accepted/expired/revoked.
-- Note: 'PENDING' is uppercase to match the Postgres enum "invite_status" definition.
CREATE UNIQUE INDEX "invites_tenant_email_pending_idx"
 ON "invites" ("tenant_id", "email")
 WHERE "status" = 'PENDING';

-- Enforces unique slugs only among non-deleted tenants, so slug can
-- be reused after soft delete.
CREATE UNIQUE INDEX "tenants_slug_active_idx"
 ON "tenants" ("slug")
 WHERE "deleted_at" IS NULL;

-- One active integration per platform type per tenant; deleted one
-- doesn't block reconnecting.
CREATE UNIQUE INDEX "integrations_active_idx"
 ON "integrations" ("tenant_id", "type")
 WHERE "deleted_at" IS NULL;