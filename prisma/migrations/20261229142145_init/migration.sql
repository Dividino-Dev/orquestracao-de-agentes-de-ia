-- CreateTable
CREATE TABLE "OfficeState" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "initialized" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Agent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "approval" BOOLEAN NOT NULL,
    "workspaceSpaces" TEXT NOT NULL,
    "directoryAccess" TEXT,
    "createdAt" REAL NOT NULL,
    "position" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "OfficeTask" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "brief" TEXT NOT NULL,
    "pdf" TEXT,
    "status" TEXT NOT NULL,
    "createdAt" REAL NOT NULL,
    "updatedAt" REAL NOT NULL,
    "position" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "OfficeTaskStep" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "agentId" TEXT NOT NULL,
    "agentName" TEXT NOT NULL,
    "agentRole" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "approval" BOOLEAN NOT NULL,
    "status" TEXT NOT NULL,
    "output" TEXT NOT NULL,
    "error" TEXT,
    "note" TEXT NOT NULL,
    "startedAt" REAL,
    "finishedAt" REAL,
    CONSTRAINT "OfficeTaskStep_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "OfficeTask" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Agent_position_idx" ON "Agent"("position");

-- CreateIndex
CREATE INDEX "OfficeTask_position_idx" ON "OfficeTask"("position");

-- CreateIndex
CREATE INDEX "OfficeTaskStep_taskId_position_idx" ON "OfficeTaskStep"("taskId", "position");
