-- Login is email and password with JWT sessions, so these NextAuth adapter tables are never used.
-- Sign-in sessions live in "LoginSession", which stays.
DROP TABLE "Account";
DROP TABLE "Session";
DROP TABLE "VerificationToken";
