ALTER TABLE "stores" ADD COLUMN "last_reset_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "stores" ADD COLUMN "last_reset_by" uuid;--> statement-breakpoint
ALTER TABLE "stores" ADD CONSTRAINT "stores_last_reset_by_fkey" FOREIGN KEY ("last_reset_by") REFERENCES "accounts"("id") ON DELETE no action ON UPDATE no action;