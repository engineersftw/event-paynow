ALTER TABLE "payments" ADD COLUMN "recipient_name" text;--> statement-breakpoint
ALTER TABLE "stores" ADD COLUMN "recipient_name" text;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_recipient_name_check" CHECK ("payments"."recipient_name" IS NULL OR length(trim("payments"."recipient_name")) BETWEEN 1 AND 80);--> statement-breakpoint
ALTER TABLE "stores" ADD CONSTRAINT "stores_recipient_name_check" CHECK ("stores"."recipient_name" IS NULL OR length(trim("stores"."recipient_name")) BETWEEN 1 AND 80);