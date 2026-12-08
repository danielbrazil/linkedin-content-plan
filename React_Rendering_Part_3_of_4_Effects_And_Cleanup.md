# React: rendering, state, and hooks | Part 3/4

Ana switches from order 106 to 105. The stock indicator must stop listening to 106 and start listening to 105.

133\. When do I actually need an Effect?

Ask what causes the work:

• Current inputs? Calculate quantity × unit price during render.
• A particular click? Save the note in that event handler.
• An ongoing external connection? Synchronize the stock subscription in an Effect.

An Effect is not the default place for calculations or button actions.

134\. What do dependencies and cleanup do?

📝 Example:
useEffect(() => {
  return subscribe(orderId, onStockUpdate);
}, [orderId, subscribe, onStockUpdate]);

Here subscribe returns an unsubscribe function. On selection change, React cleans up the old subscription, then sets up the new one. On unmount, it cleans up again.

A closure captures the values from its setup. Omit a dependency that setup reads, and the listener may keep using an old value: for example, order 106 when the screen already shows 105.

List the reactive values setup reads, not just the ones you want to trigger it. A new function identity can also cause a re-sync. Cleanup only stops the work it actually cancels or disconnects.

135\. Why does Strict Mode repeat things?

Development Strict Mode calls functions that should be pure an extra time. At the root, it also probes an initial Effect:

subscribe 106 → unsubscribe 106 → subscribe 106

One listener should remain. If you have two, cleanup is missing or incomplete. This is a development check, not a second production subscription.

📌 Interview takeaway:
“Effects synchronize external systems. Dependencies keep the setup current; cleanup reverses it.”

➡️ Next: refs, state ownership, and when a reducer makes transitions clearer.

Worked example and runnable checks:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/React_Rendering_State_And_Hooks.md

#React #JavaScript #InterviewPrep
