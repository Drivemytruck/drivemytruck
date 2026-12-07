-- AlterTable
ALTER TABLE "CompanyProfile" ADD COLUMN     "isAgency" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "DriverProfile" ADD COLUMN     "hideFromAgencies" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ProfileView" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfileView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProfileView_companyId_createdAt_idx" ON "ProfileView"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "ProfileView_driverId_idx" ON "ProfileView"("driverId");
