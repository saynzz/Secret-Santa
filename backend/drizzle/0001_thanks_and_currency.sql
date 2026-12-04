ALTER TABLE "assignments" ADD COLUMN "thanks_text" text;--> statement-breakpoint
ALTER TABLE "assignments" ADD COLUMN "thanks_photo" text;--> statement-breakpoint
ALTER TABLE "assignments" ADD COLUMN "thanks_thumb" text;--> statement-breakpoint
ALTER TABLE "assignments" ADD COLUMN "thanked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "wishlist_items" ADD COLUMN "currency" text;