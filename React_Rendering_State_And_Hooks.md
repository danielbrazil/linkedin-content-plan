# React: rendering, state, and hooks

Ana types “Gift” in the note for order 106. She reverses the order list, and the note appears under order 105. Next, she clicks “Add three,” but the quantity moves from 1 to 2. Finally, she switches orders and needs the stock indicator to stop listening to the old one.

These are three different problems: **identity**, **queued state updates**, and **external synchronization**. Our order editor makes each one visible. The final step is deciding who should own each piece of state.

## Follow the four parts

1. [Rendering, commit, and identity](./React_Rendering_Part_1_of_4_Render_Commit_And_Keys.md)
2. [Snapshots, batching, and hook order](./React_Rendering_Part_2_of_4_Snapshots_Batching_And_Hooks.md)
3. [Effects, dependencies, and cleanup](./React_Rendering_Part_3_of_4_Effects_And_Cleanup.md)
4. [Refs, state ownership, and reducers](./React_Rendering_Part_4_of_4_Refs_Ownership_And_Reducers.md)

## The worked order editor

| Action | Broken or incomplete approach | Expected result |
|---|---|---|
| Type “Gift” for order 106, then reverse the list | Rows keyed by array position | With order identifiers as keys, “Gift” stays with 106. |
| Add three from quantity 1 | Queue `setQuantity(quantity + 1)` three times | Three functional updates produce 4; three replacements from the same snapshot produce 2. |
| Switch from order 106 to 105 | Leave the old stock listener attached | Unsubscribe from 106, then subscribe to 105. |
| Add an item, then select another order | Independently manage selection, quantity, and total | One selection action resets quantity; total is recalculated from quantity. |

These are observable behaviors, not rendering performance benchmarks. The example uses simulated stock notifications and does not contact a server.

## 126. What happens during React's render and commit phases?

**Simple answer:** Render decides what the screen should show. Commit applies the necessary changes to the host, such as the browser's Document Object Model (DOM).

Clicking “Reverse orders” queues a state update. During render, React calls components to compute the new order list. During commit, it updates the page where needed. A component can render even when the resulting DOM does not change. React can also discard render work without committing it.

**Interview answer:** “Render calculates the next screen. Commit applies it. A render is not proof that the page changed.”

## 127. How do reconciliation and stable keys affect component identity?

**Simple answer:** Reconciliation is how React matches the next element tree to the previous one. For siblings, stable keys help it identify which item moved, remained, or disappeared. Component type and position in the tree also matter.

```jsx
orders.map(order => <OrderRow key={order.id} order={order} />)
```

In the lab, each `OrderRow` owns a draft note. With position keys `0` and `1`, the first row retains “Gift” even after a different order occupies that slot. With stable order keys, the row instance follows order 106 when it moves within the same list. Keys only need to be unique among siblings. A changed key or component type can reset state; a key does not preserve state across arbitrary parents or unmounts.

**Interview answer:** “I key reorderable rows by stable item identifiers because local state should follow the item, not the array slot.”

## 128. How do props and state differ, and why should render logic remain pure?

**Simple answer:** Props are inputs from a parent. State is component memory that React manages across renders. Treat both as read-only snapshots while rendering.

```js
const visibleOrders = reversed ? [...orders].reverse() : orders;
```

`orders.reverse()` would mutate the input array. Copying first calculates the new order without changing the parent's data. Render should not write to external systems or mutate its inputs. Keep interaction-specific work in event handlers, and synchronize external systems in Effects when appropriate. Pure rendering lets React rerun or discard calculations without repeating external actions.

**Interview answer:** “Props come in, state persists between renders, and render calculates from both without mutating them or performing side effects.”

## 129. Why does state behave like a snapshot, and when are functional updates necessary?

**Simple answer:** Each render gets its own state values. A handler created in that render keeps seeing those values, even after it calls a setter.

From `quantity = 1`, three calls to `setQuantity(quantity + 1)` enqueue the same replacement: `2`, `2`, `2`. Three calls to `setQuantity(previous => previous + 1)` apply to the pending value in order: `1 → 2 → 3 → 4`.

Use an updater when the next value depends on pending state, especially when updates can queue together. Use a replacement when you already know the desired value, such as `setQuantity(1)` to reset. Keep updater functions pure.

**Interview answer:** “A setter doesn't rewrite the current closure. I use a functional updater to calculate from the previous queued value.”

## 130. How does batching affect multiple state updates?

**Simple answer:** React can process multiple queued updates together rather than commit an intermediate screen after each setter.

If one click sets both the selected order and quantity, React can present the final combination together. Batching does not turn three replacements into increments; the kind and order of each queued update still matter. Modern React roots also batch many updates outside React event handlers. Do not expect unrelated user clicks to share a batch or rely on an exact render count.

**Interview answer:** “Batching changes when React processes queued work; it does not change what each replacement or updater means.”

## 131. What causes a component to re-render?

**Simple answer:** An update to the component's state or a context it reads can trigger a render. A parent rendering also normally renders its children, even if a child's props have not changed.

React can skip work, for example when a state value is unchanged by `Object.is`, or when memoization lets a child skip work from its parent. Memoization does not block the child's own state or subscribed context updates. A render does not imply a DOM write.

**Interview answer:** “State, parent rendering, and context are common sources. I distinguish renders from actual page changes.”

## 132. What rules must hooks follow, and why does hook call order matter?

**Simple answer:** Call ordinary Hooks at the top level of React function components or custom Hooks, in the same order on every render. Avoid loops, conditions, early-return branches, nested callbacks, and ordinary functions.

```jsx
function OrderRow({ order }) {
  const [note, setNote] = useState("");
  if (!order) return null;
  // Render the editor using note and setNote.
}
```

React relies on call order to match ordinary Hook calls to their state. If a call is skipped, a later call cannot reliably match its previous slot. Instead of conditionally calling `useEffect`, call it unconditionally and branch inside it. The special React `use` function has different rules and may be called in loops or conditions; the rule here covers ordinary Hooks such as `useState` and `useEffect`.

**Interview answer:** “Call ordinary Hooks unconditionally so the order stays stable between renders.”

## 133. When is an Effect needed, and when should logic stay in rendering or an event handler?

**Simple answer:** Use an Effect to keep a committed component synchronized with an external system. Compute display-only values during render; perform work caused by a particular user action in its event handler.

- **Render:** `quantity * unitPriceCents` is a derived total; no extra state or Effect required.
- **Event:** “Save note” should save because Ana clicked the button, not because the page rendered.
- **Effect:** While order 106 is selected, keep a subscription to its stock updates. Change that subscription when the selection changes.

**Interview answer:** “I ask what causes the work: the current inputs, a user action, or an ongoing external connection.”

## 134. How do Effect dependencies, cleanup, and stale closures interact?

**Simple answer:** Dependencies describe which reactive values the setup reads. When a dependency changes, React cleans up the old setup before running the new setup. It also cleans up on unmount.

```js
useEffect(() => {
  return subscribe(orderId, status => setUpdate({ orderId, status }));
}, [orderId, subscribe]);
```

The callback captures that setup's `orderId`. Omitting it could leave the listener tied to 106 after the screen moves to 105. React compares dependencies using `Object.is`; a new function or object identity can also trigger a re-sync. If an Effect only needs previous state to compute an update, a functional updater can avoid reading a captured state value. Do not omit real dependencies to silence the linter.

The lab's fake subscription stops delivery when unsubscribed. A network request may need abort and a separate stale-response guard; simply returning cleanup does not cancel arbitrary work.

**Interview answer:** “Dependencies follow the reads. Cleanup reverses the old setup, and the new setup closes over the new values.”

## 135. How does development Strict Mode expose missing cleanup or impure behavior?

**Simple answer:** Strict Mode adds development-only checks, including extra calls to functions expected to be pure. With root Strict Mode, React also probes an initial Effect with `setup → cleanup → setup`.

For order 106, that probe should leave exactly one active listener. Missing cleanup could leave two. A render that mutates a prop can also show incorrect output when React calls it again. The probe is not a production duplicate subscription; fix the setup and cleanup instead of suppressing the second setup with a ref.

**Interview answer:** “Strict Mode makes impurity and incomplete cleanup easier to see; the right Effect tolerates setup, cleanup, and setup again.”

## 136. How do useRef and useState differ?

**Simple answer:** Both retain information across renders. Updating state requests a render; changing `ref.current` does not.

```jsx
const noteInput = useRef(null);
// Attach ref={noteInput} to the input.
const focusNote = () => noteInput.current?.focus();
```

Use a ref for an input handle or timer identifier. If changing a value should change the displayed screen, use state or derive that value from current inputs. Avoid generally reading or writing `.current` during rendering; event handlers and Effects can use it when needed.

**Interview answer:** “State feeds rendering. A ref keeps an imperative handle or other value that doesn't need to trigger a render.”

## 137. When should state be lifted, derived, colocated, or shared through context?

**Simple answer:** Keep the source of truth as close to its users as practical. Don't store values you can calculate.

| Choice | Order editor example |
|---|---|
| Colocate | Keep a row's draft note in that row if nothing else needs it. |
| Lift | If the list and details panel both need the selected order, let their closest common parent own it. |
| Derive | Calculate the total from quantity and unit price rather than synchronizing a separate total. |
| Share through context | Read a shared currency setting across distant descendants without forwarding it through every layer. |

Context distributes a value; it does not decide who owns that value. A provider might store it in state, compute it, or receive it as a prop. Start with props when the path is short.

**Interview answer:** “I colocate first, lift for coordination, derive what I can, and use context when many distant consumers need the same value.”

## 138. When should useReducer replace several related useState calls?

**Simple answer:** Use a reducer when several events update related state and named actions make those transition rules easier to understand or test.

```js
function orderReducer(state, action) {
  switch (action.type) {
    case "selected": return { orderId: action.orderId, quantity: 1 };
    case "added": return { ...state, quantity: state.quantity + 1 };
    default: throw new Error(`Unknown order action: ${action.type}`);
  }
}
```

Selecting 105 from `{ orderId: 106, quantity: 2 }` produces `{ orderId: 105, quantity: 1 }` in one named transition. A single `useState` object could implement that too; `useReducer` helps when rules and actions proliferate, not because separate setters cannot be batched. Keep reducers pure and use local state for simple, independent values.

**Interview answer:** “I use a reducer when transitions are the important part of the design, not just because I count several fields.”

## Run the examples

From the repository in PowerShell, with Node.js 22:

```powershell
Set-Location '.\examples\ReactOrderState'
npm ci
npm test
```

- [React components and reducer](./examples/ReactOrderState/orders.mjs)
- [Executable checks](./examples/ReactOrderState/orders.test.mjs)

Six checks exercise React DOM with jsdom, a simulated Document Object Model: two key behaviors, two update queue behaviors, Strict Mode subscription cleanup, and the editor's reset, derived total, and focus. This is not a real-browser paint, accessibility, or performance test. React's development build is used for the Strict Mode probe.

## References

- [React: render and commit](https://react.dev/learn/render-and-commit), [preserving and resetting state](https://react.dev/learn/preserving-and-resetting-state), and [keeping components pure](https://react.dev/learn/keeping-components-pure)
- [React: state as a snapshot](https://react.dev/learn/state-as-a-snapshot), [queueing updates](https://react.dev/learn/queueing-a-series-of-state-updates), [memo](https://react.dev/reference/react/memo), and [Rules of Hooks](https://react.dev/reference/rules/rules-of-hooks)
- [React: you might not need an Effect](https://react.dev/learn/you-might-not-need-an-effect), [synchronizing with Effects](https://react.dev/learn/synchronizing-with-effects), and [Strict Mode](https://react.dev/reference/react/StrictMode)
- [React: refs](https://react.dev/learn/referencing-values-with-refs), [sharing state](https://react.dev/learn/sharing-state-between-components), [context](https://react.dev/learn/passing-data-deeply-with-context), and [reducers](https://react.dev/learn/extracting-state-logic-into-a-reducer)
