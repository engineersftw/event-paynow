CREATE TABLE "payment_photos" (
	"shop_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"object_key" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_photos_shop_id_reference_pk" PRIMARY KEY("shop_id","reference"),
	CONSTRAINT "payment_photos_size" CHECK ("payment_photos"."size_bytes" BETWEEN 1 AND 10485760)
);
--> statement-breakpoint
ALTER TABLE "payment_photos" ADD CONSTRAINT "payment_photos_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_photos" ADD CONSTRAINT "payment_photos_payment_fkey" FOREIGN KEY ("shop_id","reference") REFERENCES "payments"("shop_id","reference") ON DELETE cascade ON UPDATE no action;