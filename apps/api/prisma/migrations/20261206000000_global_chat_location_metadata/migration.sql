ALTER TABLE "GlobalMessage" ADD COLUMN "locationAccuracy" REAL;
ALTER TABLE "GlobalMessage" ADD COLUMN "locationTimestamp" DATETIME;

ALTER TABLE "User" ADD COLUMN "assistantAccessRequested" BOOLEAN NOT NULL DEFAULT false;
