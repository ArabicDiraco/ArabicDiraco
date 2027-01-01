# Customer Notifications & Preference Management

Implemented in `src/lib/server/customer/notificationPrefs.ts` and exposed at `GET/POST /api/v1/customer/notifications`.

## 1. Supported Notification Categories

1. `subscription_activation`
2. `esim_provisioning`
3. `payment_confirmation` *(Mandatory — cannot be disabled)*
4. `renewal_reminders`
5. `usage_alerts`
6. `low_data_balance`
7. `subscription_expiration`
8. `provider_incidents`
9. `security_alerts` *(Mandatory — cannot be disabled)*

## 2. Deduplication & Delivery Channels

- **Duplicate Prevention:** `telebey_customer_notifications_log` enforces `UNIQUE (user_id, dedup_key)`. Replaying the same `dedupKey` returns HTTP `200` with `deduplicated: true` so customers never receive repeated push/email alerts for a single event.
- **Channel Routing:** Reuses registered iOS APNs / Android FCM devices (`/api/v1/devices`), email (`mail.ts`), and in-app notifications (`/notifications`), honoring per-channel (`push`, `email`, `inApp`) and non-essential category preferences.
