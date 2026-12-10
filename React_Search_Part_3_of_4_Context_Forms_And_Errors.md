# Building a resilient React search screen | Part 3/4

Typing in the search field shouldn't update unrelated settings consumers. A failed request shouldn't crash the screen either.

145\. How can context update fewer consumers?

React compares provider values with Object.is. A new object is different even if its fields are the same. Keep fast-changing drafts local. Stabilize a provider value when its contents haven't changed, and split unrelated contexts when consumers need different data.

Memoizing a consumer doesn't block updates to a context it reads.

146\. Controlled or uncontrolled input?

Controlled: React supplies value and onChange. Use it when other logic needs the draft while editing or when the screen must coordinate clearing.

Uncontrolled: the field owns its current value. Give it defaultValue if needed and read the named field with FormData on submit. Don't switch between the two modes mid-life.

The lab uses a controlled draft, but only Enter or Search submits it.

147\. What does an error boundary catch?

A boundary can show a fallback if a descendant throws during rendering. It doesn't normally catch event-handler errors, rejected asynchronous requests, server rendering errors, or errors in the boundary itself.

📝 Example:
Request fails offline → search Hook returns an error → show Retry.
Result row throws while rendering → nearest boundary can show a fallback.

Retry repeats the submitted query and returns focus to the search input before the Retry button disappears.

📌 Interview takeaway:
“Handle expected request failures in the request flow. Use boundaries for unexpected rendering failures.”

➡️ Next: what to ship first, what hydration does, and how to test with the keyboard.

Worked example and runnable checks:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/React_Resilient_Search.md

#React #TypeScript #InterviewPrep
