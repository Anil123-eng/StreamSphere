-- Add `backdropUrl` column to Content table
ALTER TABLE "Content" ADD COLUMN "backdropUrl" TEXT;

-- Add index for backdrop filtering/usage
CREATE INDEX "Content_backdropUrl_idx" ON "Content"("backdropUrl");
