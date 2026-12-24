CREATE TABLE "shop_features" (
	"shop_id" uuid NOT NULL,
	"feature" text NOT NULL,
	"enabled" boolean NOT NULL,
	CONSTRAINT "shop_features_shop_id_feature_pk" PRIMARY KEY("shop_id","feature")
);
--> statement-breakpoint
ALTER TABLE "shop_features" ADD CONSTRAINT "shop_features_shop_id_stores_id_fk" FOREIGN KEY ("shop_id") REFERENCES "stores"("id") ON DELETE no action ON UPDATE no action;