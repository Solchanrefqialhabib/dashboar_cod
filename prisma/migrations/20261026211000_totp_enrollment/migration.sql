CREATE TYPE "AuthChallengePurpose" AS ENUM ('LOGIN', 'TOTP_ENROLLMENT');

ALTER TABLE "AuthChallenge"
ADD COLUMN "purpose" "AuthChallengePurpose" NOT NULL DEFAULT 'LOGIN',
ADD COLUMN "totpSecretEncrypted" TEXT;
