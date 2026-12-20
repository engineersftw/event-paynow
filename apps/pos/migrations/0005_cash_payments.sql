ALTER TABLE "payments" ALTER COLUMN "payload" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "payment_method" text DEFAULT 'paynow' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_method_check" CHECK (("payments"."payment_method" = 'paynow' AND "payments"."payload" IS NOT NULL)
        OR ("payments"."payment_method" = 'cash' AND "payments"."payload" IS NULL
          AND "payments"."status" = 'received'
          AND "payments"."created_by" IS NOT NULL AND "payments"."created_by" = "payments"."received_by"
          AND "payments"."created_at" = "payments"."received_at"));