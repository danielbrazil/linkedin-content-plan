# JavaScript: what actually runs in the browser? | Part 4/4

Ana types "c", then "co". The "co" results arrive first. Later, the old "c" response replaces them.

Both requests succeeded. The page accepted the wrong owner of the results.

111\. How do events reach a parent listener?

The DOM (Document Object Model) represents the page as nodes. A bubbling click travels through capture, target, then bubble phases.

Attach one listener to the stable results list: event delegation also handles buttons created later.

event.target may be the span INSIDE the clicked button. event.currentTarget is the list holding the listener.

Use target.closest("button[data-product-id]") after checking target is an Element, then check the button belongs to the list.

Not every event bubbles. preventDefault and stopPropagation solve different problems.

112\. What is debounce?

Debouncing delays an action until events stop arriving for a chosen interval. Each new event cancels the pending timer and starts a new one.

For search: wait until Ana stops typing for 250 milliseconds, rather than searching on every keystroke.

Throttle instead limits how often work runs while events continue.

📝 Example:
Inputs at 0, 100, 200 milliseconds with a 250-millisecond trailing debounce schedule one search around 450 milliseconds, possibly later.

Useful for reducing requests, but an ALREADY running request can still finish.

Our leading-only throttle runs the first eligible call and drops intermediate calls; it has no trailing call. Always specify the timing policy.

113\. How do we keep the latest results?

Use cancellation AND response ownership:

1. On input change, immediately increment a version and abort old work.
2. Cancel the previous debounce timer.
3. After the pause, start the next fetch with its own AbortController.
4. Publish success or failure only if its version is still current.

Why invalidate immediately? The old request could finish DURING the new debounce pause.

📝 Example:
Request A: "c", version 1.
Request B: "co", newer version.
B finishes → show it.
A finishes late → ignore it, even if it ignored abort.

Clearing input must invalidate pending work too. Current failures remain visible; obsolete failures must not replace newer results.

Abort requests cancellation; it does not undo server-side actions. Debounce alone and Promise.race do not establish which result may render.

📌 Interview takeaway:
"I reduce request starts, cancel obsolete work, and let only the latest input update the page."

Runnable browser lab and deeper explanations:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/JavaScript_Browser_Execution.md

#JavaScript #WebDevelopment #InterviewPrep
