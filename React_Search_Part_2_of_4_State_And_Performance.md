# Building a resilient React search screen | Part 2/4

Ana checks “In stock only.” Should we make another request or just filter what we already have?

142\. Server state or client state?

Server state comes from outside the client and can become stale. User interface (UI) state belongs to the interaction.

The search results are server state. The draft text and checkbox are local state. This checkbox filters received results, so no new request is needed. If the server performed the filter, include it in the request and cache key.

Use a server-state cache when you need shared data, deduplication, or freshness policies. Don't copy the same data into a second store without a reason.

143\. memo, useMemo, or useCallback?

• memo: may skip a component render when its props haven't changed.
• useMemo: may reuse a calculation result, such as an expensive sort.
• useCallback: may keep a function reference stable, for example for a memoized child.

New object or function props can prevent memo from skipping work. Own state and context updates still matter. The tiny demo filters directly; memoization isn't a correctness tool.

144\. What do I measure first?

📝 Example:
Repeat the same slow filter change with representative data. In React DevTools Profiler, inspect commits and expensive components. Check browser and network timings if React isn't the bottleneck.

Slow response, cheap render? Memoizing rows won't fix the wait.

Expensive work in rows with unchanged output? Inspect why they render, try one measured change, and compare the same interaction again.

📌 Interview takeaway:
“Measure where the delay occurs before adding a cache or memoization.”

➡️ Next: context, form inputs, and where to handle failures.

Worked example and runnable checks:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/React_Resilient_Search.md

#React #TypeScript #InterviewPrep
