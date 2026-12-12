# Business privacy operations

Owners can export a workspace from Settings → Data & privacy. The ZIP contains workspace CSVs and original attachments. Protect saved archives as financial records. SMTP passwords, invitation token hashes, private storage keys and other authentication credentials are excluded.

A deletion request starts seven days of ordinary access with a cancellation option. At the deadline, normal workspace access ends. An owner can select the archived workspace in the switcher to reach its export page while the archive is retained.

## Retention and permanent deletion

Keep `BUSINESS_RETENTION_STATUS=NEEDS_VERIFICATION` until the operator confirms the rule with a qualified adviser. Document the applicable tax periods, ongoing assessments or proceedings, backup retention, attachment lifecycle and any other holds. The application does not infer the Sri Lankan tax retention period. [Sri Lanka Data Protection Authority](https://www.dpa.gov.lk/Background)

After verification, `BUSINESS_RETENTION_DAYS` is the configured number of days counted from archiving. Set `BUSINESS_RETENTION_STATUS=VERIFIED` only after the policy has been approved. An operator can set the organisation’s `retentionHold` field before cleanup starts to block permanent deletion. This hold is administered outside the customer workspace.

The purge job requires `BUSINESS_PURGE_DATABASE_URL` for a dedicated maintenance role pointed at the same database. The ordinary app role should retain its audit-log delete restriction. The maintenance role needs access to the organisation rows, dependent business rows, audit events, operation limits and saved workspace preferences. It does not delete Mizan user accounts or personal financial records. Retain the original R2 configuration while archives have attachments. Confirm the R2 `pending/` lifecycle and the database backup policy before enabling automated purge.

The scheduled route is `/api/cron/privacy` and requires the configured cron secret. It pauses if retention is unverified or the maintenance connection is absent. When configured, it removes private objects and then tenant rows, including audit events at the end of retention. A failed run reports aggregate counts. Inspect the maintenance connection, R2 access and holds before retrying. Existing backups expire under the provider’s retention policy.

## Breach response

1. Contain the incident and preserve restricted evidence.
2. Rotate exposed keys and revoke affected sessions or signed credentials.
3. Identify affected records, workspaces and providers, and establish the incident timeline.
4. Assess notification obligations with the controller, then notify affected organisations and the Data Protection Authority as required.
5. Write a post-incident review and record corrective actions.
