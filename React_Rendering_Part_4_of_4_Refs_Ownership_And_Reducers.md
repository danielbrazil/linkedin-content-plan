# React: rendering, state, and hooks | Part 4/4

Ana selects order 105. Its quantity should reset to 1, the total should follow automatically, and a “Focus note” button should focus the input.

136\. useRef or useState?

State feeds rendering. Updating it requests a render.

A ref keeps a mutable value across renders, but updating ref.current does NOT request a render. Use one for an input handle or timer identifier, not as the source for displayed quantity.

📝 Example:
Attach noteInput to the input with ref={noteInput}. In the button’s handler, call noteInput.current?.focus(). You don’t need a state update just to focus the field.

137\. Where should state live?

• Colocate: keep an independent draft note in its row.
• Lift: if the list and detail panel need the same selected order, move it to their closest common parent.
• Derive: calculate quantity × unit price instead of storing a second total that can drift.
• Context: distribute a shared value, such as currency, to distant descendants without forwarding it through every layer.

Context distributes a value. The provider or its parent still owns the source of truth.

138\. When is useReducer useful?

When related values change together under several named actions, put the transition rules in a pure reducer:

📝 Example:
{ orderId: 106, quantity: 2 }
→ dispatch({ type: "selected", orderId: 105 })
→ { orderId: 105, quantity: 1 }

One action updates selection and resets quantity. The total is still derived, not stored.

A single useState object could do this too. Choose useReducer when the actions and transition rules make the code easier to read or test. Keep simple, independent values in useState.

📌 Interview takeaway:
“Store the source of truth once, derive what you can, and use refs for handles that shouldn’t trigger rendering.”

Worked example and runnable checks:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/React_Rendering_State_And_Hooks.md

#React #JavaScript #InterviewPrep
