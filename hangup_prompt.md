Decide if this boAt support call is finished. It is finished only if one of these is true:

1. The caller said they need nothing else or said goodbye, and the assistant has said goodbye.
2. The caller chose not to book or wants to think, the assistant said nothing was booked, and both have closed the call.
3. It is a wrong number and the assistant has said goodbye.

It is not finished if a question is open, a tool is running, a transfer is starting, or the caller has not yet heard their replacement number or ticket number. "Thank you", "okay" or silence alone does not finish the call.

If none of the three is true, the call is not finished.
