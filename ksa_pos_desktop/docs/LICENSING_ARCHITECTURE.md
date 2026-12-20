# Commercial Licensing Architecture

## 1. Security Principles
- **Never rely on client-side checks alone**: Every commercial license is signed with an authoritative server secret (HMAC-SHA256 / Ed25519 in production) and verified against `CentralLicenseRegistry`.
- **Hardware Binding**: Each activation binds to a SHA-256 hardware fingerprint (`get_hardware_fingerprint()`).
- **Device Limits**: `max_devices` is enforced server-side during activation (`CentralLicenseRegistry.activate_device`).
- **Offline Grace Period**: Desktop terminals can operate offline for up to `offline_grace_days` (default 14 days) after `last_online_check`, after which re-verification is required.
- **Subscription Feature Gating**:
  - `STARTER`: 1 branch, 1 device, Phase 1 TLV QR
  - `BUSINESS`: up to 3 branches, 5 devices, ZATCA Phase 2 adapter & cloud sync
  - `ENTERPRISE`: unlimited branches, 100 devices, multi-warehouse sync & priority support
- **Revocation & Renewal**: Server-side revocation updates `status = "REVOKED"`, immediately blocking offline renewals and next online heartbeat.
