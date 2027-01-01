# Cloud Storage Security Rules

> GitHub: [https://github.com/crypterchat/StorageSecurityRules](https://github.com/crypterchat/StorageSecurityRules)

The rules defined in this repository govern access control, retention, and size limits for media uploads across CrypterChat services.

---

## Directives

1. **Write Safeguards**: Media files must not exceed 25MB and must declare valid client-encrypted MIME types.
2. **Read Controls**: Only recipients part of the verified conversation thread can read asset buckets.
