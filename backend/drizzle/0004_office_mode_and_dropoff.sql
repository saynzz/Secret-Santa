CREATE TYPE "public"."group_mode" AS ENUM('OFFICE', 'REMOTE');--> statement-breakpoint
ALTER TABLE "assignments" ADD COLUMN "pickup_code" text;--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "mode" "group_mode" DEFAULT 'REMOTE' NOT NULL;--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "place" text;--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "codes_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN "drop_off_code" text;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN "provider" text DEFAULT 'demo' NOT NULL;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_group_pickup_code" UNIQUE("group_id","pickup_code");--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_drop_off_code_unique" UNIQUE("drop_off_code");