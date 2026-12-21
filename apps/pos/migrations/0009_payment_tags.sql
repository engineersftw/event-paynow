CREATE TABLE "payment_tags" (
	"shop_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"tag_id" uuid NOT NULL,
	CONSTRAINT "payment_tags_shop_id_reference_tag_id_pk" PRIMARY KEY("shop_id","reference","tag_id")
);
--> statement-breakpoint
CREATE TABLE "shop_tags" (
	"shop_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	CONSTRAINT "shop_tags_shop_id_id_pk" PRIMARY KEY("shop_id","id"),
	CONSTRAINT "shop_tags_shop_key" UNIQUE("shop_id","key"),
	CONSTRAINT "shop_tags_label_length" CHECK (length("shop_tags"."label") BETWEEN 1 AND 40)
);
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "submitted_details" jsonb;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_shop_reference_key" UNIQUE("shop_id","reference");--> statement-breakpoint
ALTER TABLE "payment_tags" ADD CONSTRAINT "payment_tags_payment_fkey" FOREIGN KEY ("shop_id","reference") REFERENCES "payments"("shop_id","reference") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_tags" ADD CONSTRAINT "payment_tags_tag_fkey" FOREIGN KEY ("shop_id","tag_id") REFERENCES "shop_tags"("shop_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_tags" ADD CONSTRAINT "shop_tags_shop_id_stores_id_fk" FOREIGN KEY ("shop_id") REFERENCES "stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payment_tags_by_tag" ON "payment_tags" USING btree ("shop_id","tag_id","reference");
