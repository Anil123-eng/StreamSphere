-- Add `posterUrl` and `country` columns to Content table
ALTER TABLE "Content" ADD COLUMN "posterUrl" TEXT;
ALTER TABLE "Content" ADD COLUMN "country" TEXT;

-- Add index for country filtering performance
CREATE INDEX "Content_country_idx" ON "Content"("country");
