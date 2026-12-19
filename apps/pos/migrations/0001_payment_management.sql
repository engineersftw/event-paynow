ALTER TABLE "payments" DROP CONSTRAINT "payments_check";--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "original_amount_cents" integer;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "voided_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_original_amount_check" CHECK ("payments"."original_amount_cents" BETWEEN 1 AND 10000000);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_description_check" CHECK (length("payments"."description") BETWEEN 1 AND 120);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_revision_check" CHECK ("payments"."revision" >= 0);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_check" CHECK (("payments"."status" = 'pending' AND "payments"."received_at" IS NULL
          AND "payments"."received_by" IS NULL AND "payments"."voided_at" IS NULL)
        OR ("payments"."status" = 'received' AND "payments"."received_at" IS NOT NULL
          AND "payments"."received_by" IS NOT NULL AND "payments"."received_by" = "payments"."owner_id"
          AND "payments"."voided_at" IS NULL)
        OR ("payments"."status" = 'voided' AND "payments"."received_at" IS NULL
          AND "payments"."received_by" IS NULL AND "payments"."voided_at" IS NOT NULL));