ALTER TABLE "payments" DROP CONSTRAINT "payments_shop_receiver_fkey";
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "shop_members" ADD COLUMN "joined_at" timestamp with time zone;--> statement-breakpoint
-- Existing members keep a NULL joined_at: their real join date is unknown.
ALTER TABLE "shop_members" ALTER COLUMN "joined_at" SET DEFAULT now();