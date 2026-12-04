-- Additive: a portfolio item can be a video or photo the creator uploaded. Older items are links only; they are kept.
ALTER TABLE "PortfolioItem" ADD COLUMN     "fileKey" TEXT,
ADD COLUMN     "fileSize" INTEGER,
ADD COLUMN     "hasPoster" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mimeType" TEXT;
