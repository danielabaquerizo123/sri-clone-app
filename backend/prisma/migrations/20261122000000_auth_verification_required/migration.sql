-- Additive only. Accounts created before mandatory link verification keep
-- DEFAULT false, so existing users are never blocked at login.
ALTER TABLE "Contribuyente" ADD COLUMN "verificationRequired" BOOLEAN NOT NULL DEFAULT false;
