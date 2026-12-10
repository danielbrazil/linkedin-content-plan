# Building a resilient React search screen | Part 4/4

The main search field should be ready before someone opens advanced filters. Then the whole flow needs to work without a mouse.

148\. What should load later?

Use lazy(() => import(...)) for an optional panel and render it under Suspense when opened. With code splitting in the bundler, its code can load separately; the main search need not wait. Suspense can show a loading fallback for that code. A failed import needs an error boundary, not an endless loading indicator.

An ordinary Effect request still needs its own loading state.

149\. Server rendering, client rendering, hydration, or Server Components?

• Server-side rendering (SSR): server produces initial HyperText Markup Language (HTML).
• Client rendering: browser JavaScript produces the screen.
• Hydration: attach React to matching server-generated markup so interactive components work.
• React Server Components: run outside the client bundle in a server/build environment. Their output is distinct from server-rendered HTML. A framework can combine both.

Interactive search inputs and handlers still need a Client Component.

150\. How would I test keyboard behavior?

📝 Example:
Find “Product name” by searchbox role and accessible name. Tab to it, type, press Enter, then check progress and results. Tab to “In stock only” and press Space. Simulate a failure, activate Retry by keyboard, and check where focus lands.

Resolve fake responses out of order to check that an old request can't replace the current result.

React Testing Library checks user-visible behavior in the lab. Simulated keyboard and role checks don't prove what a screen reader announces; test that in a real browser.

📌 Interview takeaway:
“Defer optional code, keep the primary path usable, and test what the user can actually do.”

Worked example and runnable checks:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/React_Resilient_Search.md

#React #TypeScript #InterviewPrep
