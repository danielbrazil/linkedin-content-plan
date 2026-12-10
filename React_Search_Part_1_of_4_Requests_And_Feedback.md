# Building a resilient React search screen | Part 1/4

Ana submits “c”, then “co”. “co” returns Coffee first. The older “c” finishes last. Which response should the screen show?

139\. What belongs in a custom Hook?

Extract behavior with a clear contract. useProductSearch(request, search) handles the request lifecycle and returns its state. The screen still owns input, filters, and presentation.

Two callers share the logic, not the same state or a cache. Give the Hook a stable search function so unrelated renders don't restart its work.

140\. What should each search state show?

• Idle: enter a product name.
• Loading: “Searching for co…” with a busy results region.
• Empty response: try another name.
• Empty after filtering: turn off “In stock only”.
• Success: result count and list.
• Error: a visible message and Retry.

Use a persistent status region for progress and counts, and an alert for failures. “No matches” is a successful response, not a failed request.

141\. How do we stop old responses from winning?

📝 Example:
“c” starts → “co” starts → “co” finishes → SHOW Coffee.
“c” finishes later → IGNORE.

Abort the old request in Effect cleanup. Check its signal before publishing either success or failure. Also match results to the current request so the old result can't appear while cleanup is pending.

The screen searches on submit, not on each keystroke. Even submitting the same query again creates a new request. In a cache library, include server-side search inputs in the query key and pass its cancellation signal to the transport.

📌 Interview takeaway:
“Cancellation saves work when possible. Request ownership keeps results correct.”

➡️ Next: which state should be local, and what actually needs optimizing?

Worked example and runnable checks:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/React_Resilient_Search.md

#React #TypeScript #InterviewPrep
