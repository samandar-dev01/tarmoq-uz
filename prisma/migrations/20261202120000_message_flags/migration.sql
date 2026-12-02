-- Chat monitoring: each message can carry the kinds of contact or payment detail found in it (a phone number, a card
-- number, a Telegram name, "naqd"...). The admin reads the marked chats at /admin/chats.
--
-- Additive only: one new column with an empty default, so every existing message simply has no flags. `IF NOT EXISTS`
-- makes a second run a no-op. The definition is what Prisma writes for `flags String[] @default([])`.
ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "flags" TEXT[] DEFAULT ARRAY[]::TEXT[];
