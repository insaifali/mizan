CREATE TABLE "CalendarPayment" (
    "organisationId" TEXT NOT NULL REFERENCES "Organisation"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "obligationKey" TEXT NOT NULL,
    "markedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("organisationId", "obligationKey")
);

CREATE TABLE "CalendarReminder" (
    "organisationId" TEXT NOT NULL REFERENCES "Organisation"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "obligationKey" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "daysBefore" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CLAIMED',
    PRIMARY KEY ("organisationId", "obligationKey", "recipientId", "daysBefore")
);
