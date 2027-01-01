# Security Rules & Cloud Policies

> Firestore: [https://github.com/crypterchat/FirestoreSecurityRules](https://github.com/crypterchat/FirestoreSecurityRules)  
> Cloud Storage: [https://github.com/crypterchat/StorageSecurityRules](https://github.com/crypterchat/StorageSecurityRules)

CrypterChat enforces zero-trust declarative security rules across all backend database collections and object storage buckets.

---

## Firestore Security Policy Highlights

- **User Isolation**: Users can only query documents belonging to their verified UID or cryptographic wallet address.
- **Immutable Audit Trails**: Status flags and message anchor references cannot be mutated once written.
- **Strict Schema Enforcement**: Reject payloads that exceed declared size limits or contain unexpected keys.

---

## Cloud Storage Rules Highlights

- **Pre-Encrypted Binaries Only**: Media files uploaded to cloud storage buckets must match client-side encrypted envelope signatures.
- **Access Ticket Verification**: Downloads require verified cryptographic session tokens.
