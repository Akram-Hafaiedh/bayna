-- A shop sets its delivery fee for each governorate: {"Tunis": 0, "Sfax": 90}. Existing shops keep their single
-- "deliveryFee", which applies to every governorate this column does not mention.
ALTER TABLE "Shop" ADD COLUMN "deliveryFees" JSONB NOT NULL DEFAULT '{}';
