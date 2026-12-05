-- Add `language` column to Content table
ALTER TABLE "Content" ADD COLUMN "language" TEXT;

-- Add index on language for filtering performance
CREATE INDEX "Content_language_idx" ON "Content"("language");
