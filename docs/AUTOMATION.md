# Automation and follow-up rules

## Priority order
1. STOP / UNSUBSCRIBE / opt-out: persist revocation and cancel pending jobs.
2. HUMAN / AGENT: set conversation mode HUMAN and notify assigned staff.
3. Booking, complaint, payment or uncertain request: hand over.
4. Deterministic FAQ/keyword rules.
5. AI grounded in active tenant knowledge.
6. Safe fallback and request one missing detail.

## Lead qualification
Collect one field at a time:
- customer name
- event type
- event date
- expected guests
- budget (optional)
- venue visit preference

Never claim date availability or a confirmed booking unless the booking system has verified it.

## Follow-up defaults
Suggested workflow: initial response immediately; follow-up tasks may be created at +2h, +24h and +72h only where a lawful and documented basis/consent exists and the customer has been told what to expect. These are tenant-configurable suggestions, not unconditional sends.

Before every send, re-check:
- lead is not BOOKED or LOST
- conversation is not HUMAN or PAUSED
- no inbound customer message since the follow-up was scheduled
- relevant consent is still granted
- customer has not opted out
- applicable platform messaging window/template requirements are satisfied
- per-customer frequency cap is not exceeded

Use timezone-aware timestamps and cancel obsolete jobs when lead state changes.
