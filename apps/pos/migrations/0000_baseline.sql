CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"issuer" text NOT NULL,
	"subject" text NOT NULL,
	CONSTRAINT "accounts_issuer_subject_key" UNIQUE("issuer","subject")
);
--> statement-breakpoint
CREATE TABLE "login_attempts" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"state" text NOT NULL,
	"nonce" text NOT NULL,
	"verifier" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"reference" text PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"submission_id" uuid NOT NULL,
	"amount_cents" integer NOT NULL,
	"merchant_name" text NOT NULL,
	"proxy_type" text NOT NULL,
	"proxy_value" text NOT NULL,
	"payload" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"received_at" timestamp with time zone,
	"received_by" uuid,
	CONSTRAINT "payments_owner_id_submission_id_key" UNIQUE("owner_id","submission_id"),
	CONSTRAINT "payments_reference_check" CHECK ("payments"."reference" ~ '^[A-Z2-7]{10}$'),
	CONSTRAINT "payments_amount_cents_check" CHECK ("payments"."amount_cents" BETWEEN 1 AND 10000000),
	CONSTRAINT "payments_proxy_type_check" CHECK ("payments"."proxy_type" IN ('mobile', 'uen')),
	CONSTRAINT "payments_check" CHECK (("payments"."status" = 'pending' AND "payments"."received_at" IS NULL AND "payments"."received_by" IS NULL)
        OR ("payments"."status" = 'received' AND "payments"."received_at" IS NOT NULL
          AND "payments"."received_by" IS NOT NULL AND "payments"."received_by" = "payments"."owner_id"))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stores" (
	"owner_id" uuid PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"proxy_type" text NOT NULL,
	"proxy_value" text NOT NULL,
	CONSTRAINT "stores_display_name_check" CHECK (length(trim("stores"."display_name")) BETWEEN 1 AND 80),
	CONSTRAINT "stores_proxy_type_check" CHECK ("stores"."proxy_type" IN ('mobile', 'uen'))
);
--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "stores"("owner_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_received_by_fkey" FOREIGN KEY ("received_by") REFERENCES "accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stores" ADD CONSTRAINT "stores_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "login_attempts_expiration" ON "login_attempts" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "payments_recent" ON "payments" USING btree ("owner_id","created_at" DESC NULLS FIRST,"reference" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "sessions_expiration" ON "sessions" USING btree ("expires_at");