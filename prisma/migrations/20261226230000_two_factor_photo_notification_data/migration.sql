-- 1. What a notification is about ({"number": 1042, "shop": "Sfax BTP"}), so it can be shown in the reader's
--    language. "title" and "body" stay: they are the English text, and all that older rows have.
ALTER TABLE "Notification" ADD COLUMN "data" JSONB;

-- 2. Two-step verification with an authenticator app. "secret" is encrypted (lib/auth/two-factor.ts) and the recovery
--    codes are only kept as hashes. A row without "enabledAt" is a setup that was started and not confirmed.
CREATE TABLE "UserTwoFactor" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "enabledAt" TIMESTAMP(3),
    "lastUsedStep" INTEGER NOT NULL DEFAULT 0,
    "recoveryHashes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,
    CONSTRAINT "UserTwoFactor_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UserTwoFactor_userId_key" ON "UserTwoFactor"("userId");
ALTER TABLE "UserTwoFactor" ADD CONSTRAINT "UserTwoFactor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 3. A person's photo: one small JPEG, made in the browser. "User"."image" holds the address it is served from.
CREATE TABLE "UserPhoto" (
    "id" TEXT NOT NULL,
    "publicPhotoId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,
    CONSTRAINT "UserPhoto_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UserPhoto_publicPhotoId_key" ON "UserPhoto"("publicPhotoId");
CREATE UNIQUE INDEX "UserPhoto_userId_key" ON "UserPhoto"("userId");
ALTER TABLE "UserPhoto" ADD CONSTRAINT "UserPhoto_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Stamp only: secrets and picture bytes never enter the activity log. The routes log turning two-step on and off.
SELECT audit_attach('UserTwoFactor', '', '', false);
SELECT audit_attach('UserPhoto', '', '', false);
