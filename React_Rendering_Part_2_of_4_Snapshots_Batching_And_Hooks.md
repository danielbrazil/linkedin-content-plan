# React: rendering, state, and hooks | Part 2/4

Quantity starts at 1. Ana clicks “Add three,” but it shows 2. The setter did run three times. What did it queue?

129\. Why is state a snapshot?

Each render has its own state values. Its event handler keeps seeing those values even after calling a setter.

📝 Example:
Call setQuantity(quantity + 1) three times from quantity = 1. Each call queues “replace with 2.” Final: 2.

Call setQuantity(previous => previous + 1) three times instead. Each updater receives the pending value: 1 → 2 → 3 → 4.

Use the updater when the next value depends on pending state. A known reset like setQuantity(1) can use a replacement.

130\. What does batching change?

Batching lets React process multiple updates together rather than show an intermediate screen after each setter. It does NOT turn repeated replacements into increments.

Separate user clicks aren’t combined into one batch. Don’t use setter count as a proxy for render or commit count.

131\. What causes a component to render again?

Its own state can change. A context it reads can change. Or its parent can render, normally rendering the child too, even with unchanged props.

React can skip work, for example for unchanged state or through memoization. Memoization does not block a component’s own state or context updates.

132\. Why does hook order matter?

React matches ordinary Hook calls with their previous state by order. Skipping a call can shift the later calls out of position.

Call ordinary Hooks at the top level of React function components or custom Hooks, before conditional returns. If effect work is conditional, put the condition INSIDE the Effect rather than around useEffect.

The special React use function has different rules; it can be called in conditions and loops.

📌 Interview takeaway:
“State is a snapshot, a setter queues work, and ordinary Hooks must keep the same call order.”

➡️ Next: listen to the right order without leaving an old listener connected.

Worked example and runnable checks:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/React_Rendering_State_And_Hooks.md

#React #JavaScript #InterviewPrep
