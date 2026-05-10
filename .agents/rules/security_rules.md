# Security & Privacy Rules

- **PII Shield**: Player emails and phone numbers must never be returned in public bracket APIs.
- **VRLS Enforcement**: Verify that `match_footage` is only accessible to the two participants and tournament admins.
- **Audit Logging**: Every manual ranking override must be logged with the Auditor’s ID and a justification string.
- **Auth Gate**: No "magnetic tile" move can be processed without a valid JWT matching the Tournament Director role.