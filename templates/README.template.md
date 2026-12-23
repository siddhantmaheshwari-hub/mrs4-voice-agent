# boAt warranty replacement voice agent

An inbound voice agent on Bolna. A boAt customer calls about a faulty product. The agent checks who is calling, checks the warranty and books a free replacement pickup, or raises a ticket and hands over to a person.

Case study for Mesa School with mock data. Not affiliated with or endorsed by boAt.

| | |
|---|---|
| Bolna agent ID | `2fe14b0b-7bc7-4daa-91a5-2f9bc24d9692` |
| Call link | https://siddhantmaheshwari-hub.github.io/mrs4-voice-agent/ |
| Pitch deck | [Google Slides](https://docs.google.com/presentation/d/15jwqj4FRm4CcOWaP2jtDAclEY01UkFF3ToRx0ILU-t8/edit?usp=sharing) |
| Agent pass rate | 11 of 25 cases run: 9 pass on their latest run, 1 fails (fix not retested yet), 1 has a check still open |
| Latency per turn | median 3,336 ms, worst 5,374 ms, over 27 replies before the speed change. After: median 2,040 ms, worst 4,605 ms, over only 7 replies |
| Tool check against the live API | 24 of 24 on 23 December 2026 |

## Components map

```mermaid
flowchart LR
  C([Caller<br/>web call or phone]) -->|speech| STT[Speech to text<br/>Deepgram nova-3<br/>backup: Sarvam saaras v3]
  STT -->|text| LLM[Language model<br/>GPT-5.4 mini<br/>backup: same model on Azure]
  LLM -->|reply| TTS[Text to speech<br/>ElevenLabs]
  TTS -->|speech| C
  LLM -->|tool call| B[Bolna custom functions]
  B -->|GET customers, orders, warranty, pickup-slots| API[(Mesa Sandbox API)]
  B -->|POST replacements, only after a clear yes| API
  B -->|POST tickets, before any handoff| API
  API -->|message or error| LLM
  LLM -->|transfer_to_human| H([Human specialist])
```

## Call flow

```mermaid
flowchart TD
  A[Mobile number and pincode] --> V{verify_customer}
  V -->|no match, 2 tries| T[raise_ticket]
  V -->|verified| O[Which order? What is wrong?]
  O -->|arrived damaged, wrong item, refund, angry| T
  O --> W{check_warranty}
  W -->|expired or not covered| K[Say why, offer a ticket]
  W -->|already open| R[Read the open RPL number]
  W -->|eligible| S{get_pickup_slots}
  S -->|no pickup here| K
  S --> Y{Read back. Clear yes?}
  Y -->|no or maybe| N[Book nothing]
  Y -->|yes| BK[book_replacement, read RPL number]
  T --> H[Transfer to a person]
```

## Files
| File | What it is |
|---|---|
| `prompt.md`, `hangup_prompt.md`, `welcome_message.txt` | What the agent says and the rules it follows |
| `tools/` | 6 API tools and the transfer tool |
| `deploy.cjs` | Creates or updates the Bolna agent. Asks for the keys and does not save them |
| `check_tools.cjs` | Runs the tool files against the live API |
| `eval_set.md` | 25 test cases: kill criteria, severity, checks and results |
| `one_pager.md` | Latency, cost and business case |

## Set up
You need Node 20 or later. There is nothing to install.
1. `node deploy.cjs --dry` checks the files without keys.
2. `node deploy.cjs` asks for your Bolna key, the class key and a transfer number, then creates the agent.
3. Set `MESA_KEY` in the terminal and run `node check_tools.cjs` to test the tools.

| Setting | Value | Why |
|---|---|---|
| Model | GPT-5.4 mini, no extra reasoning | Bolna recommends it for voice. GPT-4.1 mini stops working on 31 December 2026 |
| Temperature | 1 | Bolna accepts no other value for GPT-5 models. The rules in the prompt and tool descriptions do the work |
| Endpointing | 400 ms | Callers pause while they read a number. It adds delay to each turn |
| Words before interrupt | 2 | A cough does not stop the agent |
| Hangup on silence | 20 s | Longer than the 4.5 s slow API |
| Call timeout | 420 s | Room for a handoff, but limits cost |

## Design choices
- **Fixed date.** The sandbox date is always 23 December 2026, so the prompt overrides the real date.
- **Soft errors.** The `X-Mesa-Soft-Errors` header returns errors with HTTP 200, so the agent can read the message.
- **Fixed lists.** Issue, slot and reason can only be a value the API accepts.
- **Picking a slot is not a yes.** The agent reads everything back and books only on the next clear yes.
- **Writes are never repeated.** The first request may have worked.
- **"Damaged" gets one more question.** Arrived damaged goes to a person. Damaged later is a warranty check.

## What the agent does, and what stays with a person
The agent does the checking. A person keeps every decision that needs judgement.

| The agent does | A person decides |
|---|---|
| Checks the caller, the order and the warranty | Refunds |
| Offers the listed pickup slots | Products that arrived damaged, and wrong items |
| Books a free replacement, after the caller says yes | Angry callers, and anyone who asks for a person |
| Raises a ticket with a summary | Callers who fail verification twice |

**Left out on purpose:** promising a refund, booking without a yes, repeating a failed booking, sharing an order before verification, and giving repair steps.

## Known limits
- **No Telegram or email.** The sandbox has no notify endpoint. The action outside the call is `raise_ticket`: it creates a ticket for a specialist, who calls back within 4 hours. The instructor confirmed this is enough.
- **Transfer needs a phone call.** Bolna cannot transfer a web call. There, the ticket and its callback time are the handoff.
- **The API does not enforce verification.** Order status and warranty answer for any order ID. The agent refuses orders that are not on the verified number, but a real system must check this on the server.
- **The sandbox saves nothing.** A booked replacement is not there on the next call.
- **English only.** A caller who cannot continue in English is offered a person.

## Prompt
<!-- PROMPT -->

## Tool JSON
`PASTE_CLASS_KEY_HERE` and `PASTE_TRANSFER_NUMBER_HERE` stay as placeholders in this repo.

<!-- TOOLS -->

## Test log
<!-- EVALS -->
