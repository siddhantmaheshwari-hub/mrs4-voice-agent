# boAt warranty replacement agent: one-page note

**The problem.** A customer's earbuds, speaker or watch stops working. Every call needs the same four checks: who is calling, which order, is it under warranty, and when can a courier come. A person repeats them each time.

**What the agent does.** It does those checks in one call and books a free replacement pickup, or gives a ticket number and connects a person.

## Latency per turn (Bolna Call History)
| Turns measured | Median | Worst |
|---|---|---|
| 18 | 2222.5 ms | 4605 ms |
Slowest step: deciding that the caller has finished speaking. One change I made: the extra wait before a reply went from 900 to 500 ms, with shorter waiting lines. Before: median 3,336 ms. After: median 2,223 ms, but over only 18 replies. The table shows the numbers after the change.
Sandbox API alone, 24 checks on 23 December 2026: about 0.35 s for a normal call, 4.8 s for the slow test record.

## Cost per call
| | |
|---|---|
| One call: $0.06 × ₹91 × 3 min | ₹16.4 |
| Per resolved call, at 70% resolved | ₹23.4 |
| Per call, with a person taking the rest | ₹32.9 |
| Human call today | ₹55.0 |
| Saving per month at 10,000 calls | ₹2,21,200 |

| Number | Where it comes from |
|---|---|
| $0.06 a minute | Bolna pricing docs, Standard rate. Includes speech, model, voice, platform and India telephony |
| ₹91 a dollar | Estimate, implied by Bolna's own price list (₹3.83 = 4.2 cents) |
| 3 minutes, 70% finished without a person | Estimate. The pilot measures both |
| ₹55 a human call | Low end of ₹55 to ₹75 per connect for an outsourced team (Caller Digital, July 2026). A vendor estimate: replace it with boAt's number |
| 10,000 calls a month | Planning size, not a boAt figure |

## Business case
- **Buyer:** Head of Customer Support. IT, security and legal must also agree.
- **Why it matters to boAt:** in April to September 2021, customers claimed a replacement on 4.51% of sales orders, and warranty cost ₹65.8 crore (boAt draft IPO filing, January 2022, page 43 of the PDF). This is old data, but it is boAt's own.
- **Main result to track:** calls that end with a replacement number, or a ticket number, without a person.
- **Payback:** about 1.4 months, if setup costs ₹3 lakh (estimate).
- **Pilot:** 4 weeks, warranty calls only. Go if 70% or more finish without a person, and there are zero bookings without a clear yes.

## Limits
- It does not send the replacement number by Telegram or email: the sandbox has no notify endpoint. Its action outside the call is a ticket with a specialist callback.
- It cannot transfer a web call, only a phone call. On the web, the ticket is the handoff.
- The API answers for any order ID, so the check on whose order it is lives only in the prompt. A real system must also enforce it on the server.
