-- ============================================================
-- Example SQL Queries for Ops Console Investigations
-- Requirements: 13.3
-- ============================================================
-- Common investigation patterns for support engineers.
-- These queries reference the schema defined in migrations/001_initial_schema.sql.


-- ============================================================
-- 1. Failed Transactions by Date Range
-- ============================================================
-- Find all failed transactions within a given date range, including
-- payer/payee details and failure metadata.

SELECT
    t.id AS transaction_id,
    t.amount,
    t.currency,
    t.status,
    t.created_at,
    t.metadata->>'failure_reason' AS failure_reason,
    payer.name AS payer_name,
    payer.email AS payer_email,
    payee.name AS payee_name,
    payee.email AS payee_email
FROM transactions t
LEFT JOIN users payer ON t.payer_id = payer.id
LEFT JOIN users payee ON t.payee_id = payee.id
WHERE t.status = 'failed'
  AND t.created_at >= '2024-03-10 00:00:00'
  AND t.created_at < '2024-03-13 00:00:00'
ORDER BY t.created_at DESC;


-- ============================================================
-- 2. User Activity Audit (Events by Actor)
-- ============================================================
-- Retrieve all actions performed by a specific user, useful for
-- auditing role changes, acknowledgments, and other operations.

SELECT
    e.sequence_number,
    e.timestamp,
    e.action_type,
    e.resource_type,
    e.resource_id,
    e.payload,
    e.before_state,
    e.after_state
FROM events e
WHERE e.actor_id = 'b2c3d4e5-f6a7-8901-bcde-f12345678901'
ORDER BY e.timestamp DESC;


-- ============================================================
-- 3. Alert Frequency Analysis (Count by Severity and Source)
-- ============================================================
-- Analyze alert distribution by severity and source system to
-- identify recurring problem areas.

SELECT
    a.severity,
    a.source_system,
    COUNT(*) AS alert_count,
    COUNT(*) FILTER (WHERE a.acknowledged_at IS NOT NULL) AS acknowledged_count,
    COUNT(*) FILTER (WHERE a.acknowledged_at IS NULL) AS unacknowledged_count,
    COUNT(*) FILTER (WHERE a.is_escalated = true) AS escalated_count,
    MIN(a.created_at) AS earliest_alert,
    MAX(a.created_at) AS latest_alert
FROM alerts a
WHERE a.created_at >= '2024-03-01 00:00:00'
  AND a.created_at < '2024-04-01 00:00:00'
GROUP BY a.severity, a.source_system
ORDER BY alert_count DESC;


-- ============================================================
-- 4. Transaction Steps for a Given Transaction
-- ============================================================
-- Display the full payment lifecycle for a specific transaction,
-- showing each processing step, its outcome, and any errors.

SELECT
    ts.sequence_order,
    ts.step_name,
    ts.status,
    ts.error_code,
    ts.error_message,
    ts.started_at,
    ts.completed_at,
    EXTRACT(EPOCH FROM (ts.completed_at - ts.started_at)) AS duration_seconds
FROM transaction_steps ts
WHERE ts.transaction_id = '33333333-aaaa-bbbb-cccc-333333333333'
ORDER BY ts.sequence_order ASC;


-- ============================================================
-- 5. Incidents with Affected Transaction Counts
-- ============================================================
-- List all incidents with their current status, severity, duration,
-- and the number of transactions impacted.

SELECT
    i.id AS incident_id,
    i.title,
    i.status,
    i.severity,
    i.started_at,
    i.resolved_at,
    i.affected_transaction_count,
    CASE
        WHEN i.resolved_at IS NOT NULL
            THEN EXTRACT(EPOCH FROM (i.resolved_at - i.started_at)) / 60
        ELSE EXTRACT(EPOCH FROM (NOW() - i.started_at)) / 60
    END AS duration_minutes,
    (SELECT COUNT(*) FROM incident_updates iu WHERE iu.incident_id = i.id) AS update_count
FROM incidents i
ORDER BY
    CASE i.status
        WHEN 'active' THEN 1
        WHEN 'investigating' THEN 2
        WHEN 'resolved' THEN 3
    END,
    i.started_at DESC;


-- ============================================================
-- 6. Related Transactions for a User (24-hour window)
-- ============================================================
-- Find all transactions involving a specific user within a 24-hour
-- window around a target transaction. Useful for fraud investigation.

WITH target AS (
    SELECT created_at, payer_id, payee_id
    FROM transactions
    WHERE id = '66666666-aaaa-bbbb-cccc-666666666666'
)
SELECT
    t.id AS transaction_id,
    t.amount,
    t.currency,
    t.status,
    t.created_at,
    t.metadata->>'description' AS description
FROM transactions t, target
WHERE (t.payer_id = target.payer_id OR t.payee_id = target.payer_id)
  AND t.created_at BETWEEN (target.created_at - INTERVAL '24 hours')
                       AND (target.created_at + INTERVAL '24 hours')
  AND t.id != '66666666-aaaa-bbbb-cccc-666666666666'
ORDER BY t.created_at DESC;


-- ============================================================
-- 7. Unacknowledged Alerts Older Than 30 Minutes
-- ============================================================
-- Identify alerts that need escalation attention.

SELECT
    a.id AS alert_id,
    a.title,
    a.severity,
    a.source_system,
    a.created_at,
    EXTRACT(EPOCH FROM (NOW() - a.created_at)) / 60 AS age_minutes,
    a.is_escalated
FROM alerts a
WHERE a.acknowledged_at IS NULL
  AND a.created_at < (NOW() - INTERVAL '30 minutes')
ORDER BY a.severity DESC, a.created_at ASC;
