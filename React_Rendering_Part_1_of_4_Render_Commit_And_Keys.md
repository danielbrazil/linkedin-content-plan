# React: rendering, state, and hooks | Part 1/4

Ana types “Gift” for order 106, reverses the list, and finds her note under order 105. What moved: the order or the state?

126\. What happens during render and commit?

Render is calculation: React calls components to work out what the screen should show.

Commit is application: React updates the DOM (Document Object Model), the browser’s representation of the page, where necessary.

Click “Reverse orders” → request an update → compute the list → apply the changes. A component can render without changing the page, and some render work never commits.

127\. How do stable keys preserve identity?

Reconciliation is how React matches the next tree to the previous one. Within a list, keys help it match siblings across inserts, removals, and reorders.

📝 Example:
Before reorder: [106: “Gift”, 105: empty]

• Key by array position → [105: “Gift”, 106: empty]. The first slot kept its state.
• Key by order identifier → [105: empty, 106: “Gift”]. The state followed the order.

orders.map(order =>
  <OrderRow key={order.id} order={order} />
)

Keys only need to be unique among siblings. A changed key or component type can reset state. Keys aren’t a way to preserve state across arbitrary parents or unmounts.

128\. How do props, state, and render purity fit together?

Props are inputs from a parent. State is memory React keeps for the component. Treat both as read-only snapshots during render.

If orders is a prop, orders.reverse() mutates the parent’s array. Use [...orders].reverse() to reverse a copy instead.

Keep render free of side effects: calculate the screen there, don’t send a request or alter external data. React can run the calculation again or discard it.

📌 Interview takeaway:
“Render calculates. Commit applies. Stable keys let a row’s state follow the item rather than its position.”

➡️ Next: why adding one three times can give you 2 instead of 4.

Worked example and runnable checks:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/React_Rendering_State_And_Hooks.md

#React #JavaScript #InterviewPrep
