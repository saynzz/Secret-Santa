ALTER TABLE "memberships" ADD COLUMN "interests" text;--> statement-breakpoint
ALTER TABLE "wishlist_items" ADD COLUMN "links" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "wishlist_items" ADD COLUMN "priority" boolean DEFAULT false NOT NULL;