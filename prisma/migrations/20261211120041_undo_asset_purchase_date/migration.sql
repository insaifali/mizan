BEGIN;

LOCK TABLE "Asset" IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Asset" WHERE "purchasedOn" IS NOT NULL) THEN
    RAISE EXCEPTION 'Cannot remove the asset purchase date column while saved dates exist';
  END IF;
END;
$$;

ALTER TABLE "Asset" DROP COLUMN "purchasedOn";

COMMIT;
