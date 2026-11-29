-- Telegram alerts for creators. Additive only: one optional column. The one-time connect links use the AuthToken table.
ALTER TABLE "User" ADD COLUMN "telegramChatId" TEXT;
