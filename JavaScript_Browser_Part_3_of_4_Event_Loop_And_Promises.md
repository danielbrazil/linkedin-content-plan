# JavaScript: what actually runs in the browser? | Part 3/4

The browser provides timers and networking. The JavaScript engine executes your callbacks. Those are different jobs.

108\. What runs first?

📝 Example:
console.log("start");
setTimeout(() => console.log("timer"), 0);
Promise.resolve().then(() => console.log("promise"));
queueMicrotask(() => console.log("microtask"));
console.log("end");

Result:
start → end → promise → microtask → timer

Current synchronous code finishes first. Promise reactions and queueMicrotask use the microtask queue, in the order queued here. The timer schedules a later task.

Zero delay does not mean "interrupt now."

The browser has other threads and workers, but a long main-thread loop still blocks interaction. Endless microtasks can delay rendering too. async is not automatically parallel.

109\. How do async/await and failures work?

An async function returns a promise. Returning fulfills it; throwing rejects it. await suspends that function, not the whole browser, and throws a rejection at the await point.

Use try/catch around awaited operations when you can handle the failure.

📝 Example:
const response = await fetch(url);
if (!response.ok) throw new Error(
  `HTTP ${response.status}`);
const products = await response.json();

HTTP means Hypertext Transfer Protocol. A 404 or 503 does not normally reject fetch by itself. Check status; body parsing can fail too.

Show a real error instead of silently turning failure into an empty result.

110\. Which promise combination fits?

• Promise.all: need every success; rejects when an input rejects.
• Promise.allSettled: wait for every outcome, including failures.
• Promise.race: first settlement, whether success OR failure.
• Promise.any: first success; AggregateError if every input rejects.

all and allSettled preserve input order, not completion order.

📝 Example:
Required product + price → all.
Independent optional panels → allSettled.
First successful equivalent source → any.

None cancels unfinished work. A race against a timer can end your wait while the request keeps running.

📌 Interview takeaway:
"I separate synchronous execution, queued callbacks, promise outcomes, and cancellation."

➡️ Next: stop an old search response overwriting the new one.

Examples and deeper explanations:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/JavaScript_Browser_Execution.md

#JavaScript #WebDevelopment #InterviewPrep
