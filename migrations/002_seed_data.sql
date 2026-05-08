-- Migration: 002_seed_data
-- Description: Seed data for development and testing
-- Requirements: 13.3

-- ============================================================
-- Users (various roles: Admin, Support_Engineer, Viewer, Auditor)
-- ============================================================

INSERT INTO users (id, email, name, role, is_active, created_at, updated_at) VALUES
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567890', 'alice.chen@travelfi.io', 'Alice Chen', 'Admin', true, '2024-01-05 09:00:00', '2024-01-05 09:00:00'),
  ('b2c3d4e5-f6a7-8901-bcde-f12345678901', 'bob.martinez@travelfi.io', 'Bob Martinez', 'Support_Engineer', true, '2024-01-10 10:30:00', '2024-01-10 10:30:00'),
  ('c3d4e5f6-a7b8-9012-cdef-123456789012', 'carol.nguyen@travelfi.io', 'Carol Nguyen', 'Support_Engineer', true, '2024-01-12 14:00:00', '2024-01-12 14:00:00'),
  ('d4e5f6a7-b8c9-0123-defa-234567890123', 'david.kim@travelfi.io', 'David Kim', 'Viewer', true, '2024-02-01 08:15:00', '2024-02-01 08:15:00'),
  ('e5f6a7b8-c9d0-1234-efab-345678901234', 'eva.johnson@travelfi.io', 'Eva Johnson', 'Auditor', true, '2024-02-15 11:45:00', '2024-02-15 11:45:00'),
  ('f6a7b8c9-d0e1-2345-fabc-456789012345', 'frank.deactivated@travelfi.io', 'Frank Deactivated', 'Viewer', false, '2024-01-20 09:00:00', '2024-03-01 16:00:00');

-- ============================================================
-- Transactions (various statuses and amounts)
-- ============================================================

INSERT INTO transactions (id, amount, currency, status, created_at, payer_id, payee_id, metadata) VALUES
  ('11111111-aaaa-bbbb-cccc-111111111111', 1500.0000, 'USD', 'completed', '2024-03-10 08:30:00', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', 'c3d4e5f6-a7b8-9012-cdef-123456789012', '{"description": "Hotel booking - Marriott NYC", "booking_ref": "BK-20240310-001"}'),
  ('22222222-aaaa-bbbb-cccc-222222222222', 320.5000, 'EUR', 'completed', '2024-03-10 09:15:00', 'c3d4e5f6-a7b8-9012-cdef-123456789012', 'd4e5f6a7-b8c9-0123-defa-234567890123', '{"description": "Flight ticket - Paris CDG", "booking_ref": "BK-20240310-002"}'),
  ('33333333-aaaa-bbbb-cccc-333333333333', 89.9900, 'USD', 'failed', '2024-03-10 10:00:00', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', 'd4e5f6a7-b8c9-0123-defa-234567890123', '{"description": "Car rental deposit", "failure_reason": "insufficient_funds"}'),
  ('44444444-aaaa-bbbb-cccc-444444444444', 2750.0000, 'GBP', 'failed', '2024-03-11 14:20:00', 'd4e5f6a7-b8c9-0123-defa-234567890123', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', '{"description": "Premium package - London trip", "failure_reason": "provider_timeout"}'),
  ('55555555-aaaa-bbbb-cccc-555555555555', 450.0000, 'USD', 'pending', '2024-03-12 07:45:00', 'c3d4e5f6-a7b8-9012-cdef-123456789012', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', '{"description": "Airport transfer service"}'),
  ('66666666-aaaa-bbbb-cccc-666666666666', 199.9900, 'USD', 'failed', '2024-03-12 11:30:00', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', 'c3d4e5f6-a7b8-9012-cdef-123456789012', '{"description": "Travel insurance", "failure_reason": "fraud_suspected"}'),
  ('77777777-aaaa-bbbb-cccc-777777777777', 5200.0000, 'USD', 'completed', '2024-03-12 16:00:00', 'd4e5f6a7-b8c9-0123-defa-234567890123', 'c3d4e5f6-a7b8-9012-cdef-123456789012', '{"description": "Cruise booking - Caribbean", "booking_ref": "BK-20240312-005"}'),
  ('88888888-aaaa-bbbb-cccc-888888888888', 75.0000, 'USD', 'refunded', '2024-03-13 09:00:00', 'c3d4e5f6-a7b8-9012-cdef-123456789012', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', '{"description": "Cancelled excursion", "refund_reason": "customer_request"}');

-- ============================================================
-- Transaction Steps (lifecycle steps for selected transactions)
-- ============================================================

-- Steps for completed transaction 11111111
INSERT INTO transaction_steps (id, transaction_id, step_name, status, error_code, error_message, started_at, completed_at, sequence_order) VALUES
  ('aaa11111-0001-0001-0001-000000000001', '11111111-aaaa-bbbb-cccc-111111111111', 'validation', 'completed', NULL, NULL, '2024-03-10 08:30:00', '2024-03-10 08:30:01', 1),
  ('aaa11111-0001-0001-0001-000000000002', '11111111-aaaa-bbbb-cccc-111111111111', 'fraud_check', 'completed', NULL, NULL, '2024-03-10 08:30:01', '2024-03-10 08:30:03', 2),
  ('aaa11111-0001-0001-0001-000000000003', '11111111-aaaa-bbbb-cccc-111111111111', 'provider_authorization', 'completed', NULL, NULL, '2024-03-10 08:30:03', '2024-03-10 08:30:05', 3),
  ('aaa11111-0001-0001-0001-000000000004', '11111111-aaaa-bbbb-cccc-111111111111', 'settlement', 'completed', NULL, NULL, '2024-03-10 08:30:05', '2024-03-10 08:30:06', 4);

-- Steps for failed transaction 33333333 (insufficient funds)
INSERT INTO transaction_steps (id, transaction_id, step_name, status, error_code, error_message, started_at, completed_at, sequence_order) VALUES
  ('aaa33333-0001-0001-0001-000000000001', '33333333-aaaa-bbbb-cccc-333333333333', 'validation', 'completed', NULL, NULL, '2024-03-10 10:00:00', '2024-03-10 10:00:01', 1),
  ('aaa33333-0001-0001-0001-000000000002', '33333333-aaaa-bbbb-cccc-333333333333', 'fraud_check', 'completed', NULL, NULL, '2024-03-10 10:00:01', '2024-03-10 10:00:02', 2),
  ('aaa33333-0001-0001-0001-000000000003', '33333333-aaaa-bbbb-cccc-333333333333', 'provider_authorization', 'failed', 'INSUF_FUNDS', 'Payer account has insufficient balance for this transaction', '2024-03-10 10:00:02', '2024-03-10 10:00:03', 3);

-- Steps for failed transaction 44444444 (provider timeout)
INSERT INTO transaction_steps (id, transaction_id, step_name, status, error_code, error_message, started_at, completed_at, sequence_order) VALUES
  ('aaa44444-0001-0001-0001-000000000001', '44444444-aaaa-bbbb-cccc-444444444444', 'validation', 'completed', NULL, NULL, '2024-03-11 14:20:00', '2024-03-11 14:20:01', 1),
  ('aaa44444-0001-0001-0001-000000000002', '44444444-aaaa-bbbb-cccc-444444444444', 'fraud_check', 'completed', NULL, NULL, '2024-03-11 14:20:01', '2024-03-11 14:20:03', 2),
  ('aaa44444-0001-0001-0001-000000000003', '44444444-aaaa-bbbb-cccc-444444444444', 'provider_authorization', 'failed', 'PROVIDER_TIMEOUT', 'Payment provider did not respond within 30s timeout window', '2024-03-11 14:20:03', '2024-03-11 14:20:33', 3);

-- Steps for failed transaction 66666666 (fraud suspected)
INSERT INTO transaction_steps (id, transaction_id, step_name, status, error_code, error_message, started_at, completed_at, sequence_order) VALUES
  ('aaa66666-0001-0001-0001-000000000001', '66666666-aaaa-bbbb-cccc-666666666666', 'validation', 'completed', NULL, NULL, '2024-03-12 11:30:00', '2024-03-12 11:30:01', 1),
  ('aaa66666-0001-0001-0001-000000000002', '66666666-aaaa-bbbb-cccc-666666666666', 'fraud_check', 'failed', 'FRAUD_SUSPECTED', 'Transaction flagged by fraud detection: unusual location and amount pattern', '2024-03-12 11:30:01', '2024-03-12 11:30:02', 2);

-- ============================================================
-- Alerts (various severities and sources)
-- ============================================================

INSERT INTO alerts (id, title, severity, source_system, description, created_at, acknowledged_at, acknowledged_by, is_escalated) VALUES
  ('alert001-aaaa-bbbb-cccc-111111111111', 'High failure rate on payment provider Alpha', 'critical', 'payment-gateway', 'Failure rate exceeded 15% threshold in the last 5 minutes. Provider Alpha returning 503 errors.', '2024-03-12 10:00:00', '2024-03-12 10:05:00', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', true),
  ('alert002-aaaa-bbbb-cccc-222222222222', 'Database connection pool near capacity', 'warning', 'infrastructure', 'Connection pool utilization at 85%. Consider scaling or investigating long-running queries.', '2024-03-12 10:30:00', NULL, NULL, false),
  ('alert003-aaaa-bbbb-cccc-333333333333', 'Unusual login pattern detected', 'warning', 'security', 'User d4e5f6a7-b8c9-0123-defa-234567890123 logged in from 3 different countries within 1 hour.', '2024-03-12 11:00:00', '2024-03-12 11:15:00', 'c3d4e5f6-a7b8-9012-cdef-123456789012', false),
  ('alert004-aaaa-bbbb-cccc-444444444444', 'Scheduled maintenance window approaching', 'info', 'infrastructure', 'Database maintenance scheduled for 2024-03-15 02:00 UTC. Expected downtime: 15 minutes.', '2024-03-12 12:00:00', '2024-03-12 12:01:00', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', false),
  ('alert005-aaaa-bbbb-cccc-555555555555', 'Fraud detection model confidence degradation', 'critical', 'ml-pipeline', 'Model accuracy dropped below 90% threshold. Last retrain: 2024-03-01.', '2024-03-12 14:00:00', NULL, NULL, true),
  ('alert006-aaaa-bbbb-cccc-666666666666', 'API response time spike', 'warning', 'api-gateway', 'P95 latency for /api/transactions exceeded 3s in the last 10 minutes.', '2024-03-12 15:30:00', NULL, NULL, false);

-- ============================================================
-- Incidents
-- ============================================================

INSERT INTO incidents (id, title, status, severity, started_at, resolved_at, affected_transaction_count) VALUES
  ('inc00001-aaaa-bbbb-cccc-111111111111', 'Payment provider Alpha outage', 'resolved', 'critical', '2024-03-12 10:00:00', '2024-03-12 11:30:00', 47),
  ('inc00002-aaaa-bbbb-cccc-222222222222', 'Elevated fraud detection false positives', 'investigating', 'warning', '2024-03-12 14:00:00', NULL, 12),
  ('inc00003-aaaa-bbbb-cccc-333333333333', 'Intermittent settlement delays', 'active', 'warning', '2024-03-13 08:00:00', NULL, 5);

-- ============================================================
-- Incident Updates
-- ============================================================

INSERT INTO incident_updates (id, incident_id, actor_id, content, status_change, created_at) VALUES
  ('upd00001-aaaa-bbbb-cccc-000000000001', 'inc00001-aaaa-bbbb-cccc-111111111111', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', 'Received reports of payment failures. Investigating provider Alpha connectivity.', 'investigating', '2024-03-12 10:05:00'),
  ('upd00002-aaaa-bbbb-cccc-000000000002', 'inc00001-aaaa-bbbb-cccc-111111111111', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', 'Confirmed provider Alpha is returning 503 errors. Routing traffic to provider Beta.', NULL, '2024-03-12 10:20:00'),
  ('upd00003-aaaa-bbbb-cccc-000000000003', 'inc00001-aaaa-bbbb-cccc-111111111111', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', 'Provider Alpha confirmed fix deployed. Restoring traffic. Monitoring for 30 minutes.', NULL, '2024-03-12 11:00:00'),
  ('upd00004-aaaa-bbbb-cccc-000000000004', 'inc00001-aaaa-bbbb-cccc-111111111111', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', 'All systems nominal. Closing incident. 47 transactions affected, all retried successfully.', 'resolved', '2024-03-12 11:30:00'),
  ('upd00005-aaaa-bbbb-cccc-000000000005', 'inc00002-aaaa-bbbb-cccc-222222222222', 'c3d4e5f6-a7b8-9012-cdef-123456789012', 'Fraud model flagging legitimate transactions at higher rate than normal. Investigating model drift.', 'investigating', '2024-03-12 14:10:00');

-- ============================================================
-- Events (audit log entries)
-- ============================================================

INSERT INTO events (sequence_number, timestamp, actor_id, action_type, resource_type, resource_id, payload, before_state, after_state, idempotency_key) VALUES
  (nextval('events_sequence_number_seq'), '2024-03-10 08:30:06', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', 'transaction_created', 'transaction', '11111111-aaaa-bbbb-cccc-111111111111', '{"amount": 1500.00, "currency": "USD"}', NULL, '{"status": "completed"}', 'evt-txn-11111111-create'),
  (nextval('events_sequence_number_seq'), '2024-03-10 09:15:00', 'c3d4e5f6-a7b8-9012-cdef-123456789012', 'transaction_created', 'transaction', '22222222-aaaa-bbbb-cccc-222222222222', '{"amount": 320.50, "currency": "EUR"}', NULL, '{"status": "completed"}', 'evt-txn-22222222-create'),
  (nextval('events_sequence_number_seq'), '2024-03-10 10:00:03', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', 'transaction_updated', 'transaction', '33333333-aaaa-bbbb-cccc-333333333333', '{"failure_reason": "insufficient_funds"}', '{"status": "pending"}', '{"status": "failed"}', 'evt-txn-33333333-fail'),
  (nextval('events_sequence_number_seq'), '2024-03-12 10:00:00', NULL, 'alert_triggered', 'alert', 'alert001-aaaa-bbbb-cccc-111111111111', '{"severity": "critical", "source": "payment-gateway"}', NULL, '{"acknowledged": false}', 'evt-alert-001-trigger'),
  (nextval('events_sequence_number_seq'), '2024-03-12 10:05:00', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', 'alert_acknowledged', 'alert', 'alert001-aaaa-bbbb-cccc-111111111111', '{"acknowledged_by": "Bob Martinez"}', '{"acknowledged": false}', '{"acknowledged": true}', 'evt-alert-001-ack'),
  (nextval('events_sequence_number_seq'), '2024-03-12 10:05:00', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', 'incident_created', 'incident', 'inc00001-aaaa-bbbb-cccc-111111111111', '{"title": "Payment provider Alpha outage", "severity": "critical"}', NULL, '{"status": "active"}', 'evt-inc-001-create'),
  (nextval('events_sequence_number_seq'), '2024-03-12 11:30:00', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', 'incident_updated', 'incident', 'inc00001-aaaa-bbbb-cccc-111111111111', '{"resolution": "Provider fix deployed"}', '{"status": "investigating"}', '{"status": "resolved"}', 'evt-inc-001-resolve'),
  (nextval('events_sequence_number_seq'), '2024-03-12 14:00:00', NULL, 'alert_triggered', 'alert', 'alert005-aaaa-bbbb-cccc-555555555555', '{"severity": "critical", "source": "ml-pipeline"}', NULL, '{"acknowledged": false}', 'evt-alert-005-trigger'),
  (nextval('events_sequence_number_seq'), '2024-03-13 09:00:00', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', 'role_changed', 'user', 'f6a7b8c9-d0e1-2345-fabc-456789012345', '{"reason": "Employee departure"}', '{"role": "Viewer", "is_active": true}', '{"role": "Viewer", "is_active": false}', 'evt-role-frank-deactivate');

-- ============================================================
-- IAM Policies
-- ============================================================

INSERT INTO iam_policies (id, name, policy_document, created_at, updated_at) VALUES
  ('pol00001-aaaa-bbbb-cccc-111111111111', 'TransactionReadOnly', '{"Version": "2024-03-01", "Statement": [{"Effect": "Allow", "Action": ["transactions:Read", "transactions:List"], "Resource": "*"}]}', '2024-01-15 10:00:00', '2024-01-15 10:00:00'),
  ('pol00002-aaaa-bbbb-cccc-222222222222', 'FullAdminAccess', '{"Version": "2024-03-01", "Statement": [{"Effect": "Allow", "Action": ["*"], "Resource": "*"}]}', '2024-01-15 10:00:00', '2024-01-15 10:00:00'),
  ('pol00003-aaaa-bbbb-cccc-333333333333', 'IncidentManagement', '{"Version": "2024-03-01", "Statement": [{"Effect": "Allow", "Action": ["incidents:Read", "incidents:Update", "incidents:Create"], "Resource": "*"}, {"Effect": "Deny", "Action": ["incidents:Delete"], "Resource": "*"}]}', '2024-02-01 09:00:00', '2024-02-01 09:00:00');

-- ============================================================
-- IAM Policy Attachments
-- ============================================================

INSERT INTO iam_policy_attachments (id, policy_id, user_id, attached_at, attached_by) VALUES
  ('att00001-aaaa-bbbb-cccc-111111111111', 'pol00002-aaaa-bbbb-cccc-222222222222', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', '2024-01-15 10:30:00', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890'),
  ('att00002-aaaa-bbbb-cccc-222222222222', 'pol00001-aaaa-bbbb-cccc-111111111111', 'd4e5f6a7-b8c9-0123-defa-234567890123', '2024-02-01 09:00:00', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890'),
  ('att00003-aaaa-bbbb-cccc-333333333333', 'pol00003-aaaa-bbbb-cccc-333333333333', 'b2c3d4e5-f6a7-8901-bcde-f12345678901', '2024-02-01 09:30:00', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890'),
  ('att00004-aaaa-bbbb-cccc-444444444444', 'pol00003-aaaa-bbbb-cccc-333333333333', 'c3d4e5f6-a7b8-9012-cdef-123456789012', '2024-02-01 09:30:00', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890');

-- ============================================================
-- Support Issues
-- ============================================================

INSERT INTO support_issues (id, transaction_id, category, confidence_score, needs_manual_review, override_category, overridden_by, created_at) VALUES
  ('sup00001-aaaa-bbbb-cccc-111111111111', '33333333-aaaa-bbbb-cccc-333333333333', 'billing', 0.92, false, NULL, NULL, '2024-03-10 10:05:00'),
  ('sup00002-aaaa-bbbb-cccc-222222222222', '44444444-aaaa-bbbb-cccc-444444444444', 'technical', 0.85, false, NULL, NULL, '2024-03-11 14:25:00'),
  ('sup00003-aaaa-bbbb-cccc-333333333333', '66666666-aaaa-bbbb-cccc-666666666666', 'fraud', 0.95, false, NULL, NULL, '2024-03-12 11:35:00'),
  ('sup00004-aaaa-bbbb-cccc-444444444444', '55555555-aaaa-bbbb-cccc-555555555555', 'general', 0.55, true, 'billing', 'c3d4e5f6-a7b8-9012-cdef-123456789012', '2024-03-12 08:00:00');
