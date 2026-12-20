CREATE TABLE "shop_invitations" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"shop_id" uuid NOT NULL,
	"invited_by" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"redeemed_by" uuid
);
--> statement-breakpoint
CREATE TABLE "shop_members" (
	"shop_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	CONSTRAINT "shop_members_shop_id_account_id_pk" PRIMARY KEY("shop_id","account_id")
);
--> statement-breakpoint
REVOKE ALL ON TABLE shop_members, shop_invitations FROM PUBLIC;
--> statement-breakpoint
-- Application memberships and invitations are managed only by the POS runtime.
DO $$
DECLARE
  role_name text;
BEGIN
  FOR role_name IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
    EXECUTE format('REVOKE ALL ON TABLE shop_members, shop_invitations FROM %I', role_name);
  END LOOP;
END;
$$;
--> statement-breakpoint
ALTER TABLE "payments" DROP CONSTRAINT "payments_check";--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "owner_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" DROP CONSTRAINT "payments_owner_id_fkey";--> statement-breakpoint
ALTER TABLE "stores" DROP CONSTRAINT "stores_pkey";--> statement-breakpoint
ALTER TABLE "stores" ALTER COLUMN "owner_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "stores" ADD COLUMN "id" uuid PRIMARY KEY DEFAULT gen_random_uuid();--> statement-breakpoint
ALTER TABLE "stores" ADD CONSTRAINT "stores_owner_id_key" UNIQUE("owner_id");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "stores"("owner_id");--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "shop_id" uuid;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "active_shop_id" uuid;--> statement-breakpoint
INSERT INTO "shop_members" ("shop_id", "account_id") SELECT "id", "owner_id" FROM "stores";--> statement-breakpoint
UPDATE "payments" AS p SET "shop_id" = s."id" FROM "stores" AS s WHERE p."owner_id" = s."owner_id";--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "shop_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_invitations" ADD CONSTRAINT "shop_invitations_shop_id_stores_id_fk" FOREIGN KEY ("shop_id") REFERENCES "stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_invitations" ADD CONSTRAINT "shop_invitations_invited_by_accounts_id_fk" FOREIGN KEY ("invited_by") REFERENCES "accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_invitations" ADD CONSTRAINT "shop_invitations_redeemed_by_accounts_id_fk" FOREIGN KEY ("redeemed_by") REFERENCES "accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_members" ADD CONSTRAINT "shop_members_shop_id_stores_id_fk" FOREIGN KEY ("shop_id") REFERENCES "stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_members" ADD CONSTRAINT "shop_members_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shop_members_account_id_idx" ON "shop_members" USING btree ("account_id");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_shop_receiver_fkey" FOREIGN KEY ("shop_id", "received_by") REFERENCES "shop_members" ("shop_id", "account_id");--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_active_shop_id_fkey" FOREIGN KEY ("active_shop_id") REFERENCES "stores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payments_shop_recent" ON "payments" USING btree ("shop_id","created_at" DESC NULLS FIRST,"reference" DESC NULLS FIRST);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_shop_id_submission_id_key" UNIQUE("shop_id","submission_id");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_check" CHECK (("payments"."status" = 'pending' AND "payments"."received_at" IS NULL
          AND "payments"."received_by" IS NULL AND "payments"."voided_at" IS NULL)
        OR ("payments"."status" = 'received' AND "payments"."received_at" IS NOT NULL
          AND "payments"."received_by" IS NOT NULL
          AND "payments"."voided_at" IS NULL)
        OR ("payments"."status" = 'voided' AND "payments"."received_at" IS NULL
          AND "payments"."received_by" IS NULL AND "payments"."voided_at" IS NOT NULL));
--> statement-breakpoint
-- The serving release still inserts shops using only the legacy owner key.
CREATE FUNCTION pos_add_legacy_shop_member() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  EXECUTE format('INSERT INTO %I.shop_members (shop_id, account_id) VALUES ($1, $2)', TG_TABLE_SCHEMA)
    USING NEW.id, NEW.owner_id;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION pos_add_legacy_shop_member() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER pos_add_legacy_shop_member AFTER INSERT ON stores
FOR EACH ROW WHEN (NEW.owner_id IS NOT NULL) EXECUTE FUNCTION pos_add_legacy_shop_member();
--> statement-breakpoint
CREATE FUNCTION pos_set_legacy_payment_shop() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  EXECUTE format('SELECT id FROM %I.stores WHERE owner_id = $1', TG_TABLE_SCHEMA)
    INTO NEW.shop_id USING NEW.owner_id;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER pos_set_legacy_payment_shop BEFORE INSERT ON payments
FOR EACH ROW WHEN (NEW.shop_id IS NULL) EXECUTE FUNCTION pos_set_legacy_payment_shop();
