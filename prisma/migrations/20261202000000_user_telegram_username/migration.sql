-- A Telegram username on the account, next to the phone (sign-up asks for at least one of the two). Additive only: one optional column.
ALTER TABLE "User" ADD COLUMN "telegramUsername" TEXT;
