-- CreateEnum
CREATE TYPE "PhotoStatus" AS ENUM ('TO_REVIEW', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AiStatus" AS ENUM ('PENDING', 'PROCESSING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "line_list_items" (
    "id" UUID NOT NULL,
    "season" TEXT,
    "division_description" TEXT,
    "style_code" TEXT NOT NULL,
    "color_code" TEXT NOT NULL,
    "gender" TEXT,
    "emea" TEXT,
    "style_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "line_list_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "photos" (
    "id" UUID NOT NULL,
    "original_filename" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "thumbnail_key" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "taken_at" TIMESTAMP(3),
    "camera_model" TEXT,
    "status" "PhotoStatus" NOT NULL DEFAULT 'TO_REVIEW',
    "color_tag" TEXT,
    "garment_tag" TEXT,
    "background_tag" TEXT,
    "description" TEXT,
    "ai_status" "AiStatus" NOT NULL DEFAULT 'PENDING',
    "ai_error" TEXT,
    "style_code" TEXT,
    "color_code" TEXT,
    "line_list_item_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "line_list_items_style_code_idx" ON "line_list_items"("style_code");

-- CreateIndex
CREATE UNIQUE INDEX "line_list_items_style_code_color_code_key" ON "line_list_items"("style_code", "color_code");

-- CreateIndex
CREATE UNIQUE INDEX "photos_storage_key_key" ON "photos"("storage_key");

-- CreateIndex
CREATE UNIQUE INDEX "photos_thumbnail_key_key" ON "photos"("thumbnail_key");

-- CreateIndex
CREATE INDEX "photos_status_created_at_idx" ON "photos"("status", "created_at");

-- CreateIndex
CREATE INDEX "photos_style_code_color_code_idx" ON "photos"("style_code", "color_code");

-- CreateIndex
CREATE INDEX "photos_line_list_item_id_idx" ON "photos"("line_list_item_id");

-- AddForeignKey
ALTER TABLE "photos" ADD CONSTRAINT "photos_line_list_item_id_fkey" FOREIGN KEY ("line_list_item_id") REFERENCES "line_list_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
