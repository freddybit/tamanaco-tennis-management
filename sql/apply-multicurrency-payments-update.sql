-- Actualización NO DESTRUCTIVA e idempotente para BD existentes (Neon dev / local)
-- Aplica el delta de SPEC-026 sobre Payment sin pérdida de datos. Nunca ejecutar drop.sql sobre Neon dev.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'payment'
      AND column_name = 'bolivarexchange'
      AND (numeric_precision IS DISTINCT FROM 12 OR numeric_scale IS DISTINCT FROM 4)
  ) THEN
    ALTER TABLE payment
      ALTER COLUMN bolivarexchange TYPE NUMERIC(12,4);
  END IF;
END $$;

ALTER TABLE payment
  ALTER COLUMN bolivarexchange SET NOT NULL;

ALTER TABLE payment
  ADD COLUMN IF NOT EXISTS originalamount NUMERIC(12,2);

UPDATE payment
SET originalamount = CASE
  WHEN UPPER(badge) = 'VES' AND bolivarexchange > 0
    THEN ROUND(paymentamount * bolivarexchange, 2)
  ELSE paymentamount
END
WHERE originalamount IS NULL;

ALTER TABLE payment
  ALTER COLUMN originalamount SET NOT NULL;
