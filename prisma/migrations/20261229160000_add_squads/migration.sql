CREATE TABLE "Squad" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO "Squad" ("id", "name") VALUES ('main', 'Squad principal');

ALTER TABLE "Agent" ADD COLUMN "squadId" TEXT NOT NULL DEFAULT 'main';
ALTER TABLE "OfficeTask" ADD COLUMN "squadId" TEXT NOT NULL DEFAULT 'main';

CREATE INDEX "Agent_squadId_position_idx" ON "Agent"("squadId", "position");
CREATE INDEX "OfficeTask_squadId_position_idx" ON "OfficeTask"("squadId", "position");