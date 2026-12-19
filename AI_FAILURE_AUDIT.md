# AI Failure Audit — Homework 3

## Scope and provenance

This audit examines three intentionally faulty AI-generated candidate
implementations created during the audit.

These candidates are isolated inside
`src/features/flash-sale/ai-failure-audit.test.ts`.
They are not imported by the application and are not presented as
historical defects that were previously shipped.

Each reproduction demonstrates the candidate's incorrect behavior and
compares it with the current application implementation.

## Failure 1 — Countdown based on callback count

### Faulty assumption

Each timer callback represents exactly one second of elapsed time.

### Candidate behavior

The candidate subtracts 1,000 milliseconds per callback.

Starting from 5,000 milliseconds, if three real seconds pass but only
one callback executes, the candidate reports 4,000 milliseconds.

The correct remaining time is 2,000 milliseconds.

### Impact

Delayed callbacks cause the displayed countdown to drift from the
intended deadline.

### Correction

`anti-drift-timer.ts` calculates:

```ts
Math.max(0, targetTime - Date.now())
```

The deadline remains fixed, and each callback reads the current clock.

### Evidence

Test:
`demonstrates callback-count drift versus a deadline-based timer`

The test advances the mocked wall clock by three seconds while
delivering only one animation callback.

### Remaining limitation

This corrects accumulated callback delay. It does not protect against
system-clock changes or establish an authoritative server clock.

## Failure 2 — Asynchronous gap between stock check and commit

### Faulty assumption

A stock check remains valid after an asynchronous operation completes.

### Candidate behavior

The candidate checks that one item is available, awaits a Promise,
and then decrements stock without checking again.

Two requests both pass the initial check. Both report success, and
available stock becomes -1.

### Impact

The implementation oversells inventory.

### Correction

`inventory-engine.ts` checks `expectedVersion` and commits the stock
update synchronously, without an asynchronous boundary between them.

Every successful inventory change increments the version.

Two requests using the same initial version cannot both reserve stock
successfully in the same engine instance.

### Evidence

Test:
`demonstrates overselling when an await separates stock check and update`

The candidate accepts both requests and produces negative stock.
The corrected engine accepts one and returns `VERSION_CONFLICT`
for the other.

### Remaining limitation

This is single-instance JavaScript coordination. A production service
requires server-side atomic updates or database transactions across
all participating clients and processes.

## Failure 3 — Checkout without a transition guard

### Faulty assumption

Checkout arithmetic can be applied whenever a checkout request arrives.

### Candidate behavior

The candidate moves two units from reserved to sold twice for the
same reservation.

Reserved stock becomes -2 and sold stock becomes 4, although only
two units were reserved.

### Impact

Repeated checkout corrupts inventory and records duplicate sales.

### Correction

`inventory-engine.ts` permits checkout only while the reservation
status is `reserved`.

After successful checkout, the status becomes `checked-out`.
A repeated checkout returns `INVALID_TRANSITION` without changing stock.

### Evidence

Test:
`demonstrates duplicate checkout without a state-transition guard`

The candidate produces negative reserved stock.
The corrected engine keeps reserved stock at 0 and sold stock at 2.

## Verification

Run the isolated audit reproductions:

```bash
npm test -- src/features/flash-sale/ai-failure-audit.test.ts
```

Run the complete project checks:

```bash
npm test
npm run lint
npm run build
```

The audit test assertions cover both the faulty candidate outcomes and
the corrected implementation outcomes. Test execution results should
be recorded from the actual command output.

## Review conclusions

AI-generated implementations must be checked against explicit
invariants and state transitions.

For this simulation, review includes:

- Deadline correctness after delayed callbacks.
- Non-negative inventory quantities.
- Conservation of available, reserved, and sold stock.
- Version validation before inventory updates.
- Rejection of repeated terminal transitions.
- Expiry validation at the time of checkout.