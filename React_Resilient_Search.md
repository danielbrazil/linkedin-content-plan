# Building a resilient React search screen

Ana searches for `c`, then changes her search to `co` and submits again. `co` finishes first and displays Coffee. The older `c` request finishes last. If both responses can update the same screen without a check, the page can show results for the wrong search.

**A resilient search screen knows which request owns the results, tells the user what happened, and gives them a way to recover.** Start there; performance and delivery decisions come after correctness.

## Follow the four parts

1. [Request ownership and feedback](./React_Search_Part_1_of_4_Requests_And_Feedback.md)
2. [State ownership and performance](./React_Search_Part_2_of_4_State_And_Performance.md)
3. [Context, forms, and failure recovery](./React_Search_Part_3_of_4_Context_Forms_And_Errors.md)
4. [Code delivery, rendering, and keyboard tests](./React_Search_Part_4_of_4_Delivery_And_Testing.md)

## The worked example

1. **Typing changes a draft, not the active search.** Pressing Enter or clicking Search creates a new request object. Even submitting the same text again creates a distinct request.
2. **Submitting `co` replaces `c`.** The new render shows loading until the matching request settles. Effect cleanup aborts the old request; its callback checks that signal before publishing, even if the transport didn't honor cancellation.
3. **The outcome determines what Ana sees.** No products from the server and no products after a local filter are different empty states. A current failure offers Retry, which repeats the submitted query, not whatever Ana has typed since.
4. **Keyboard focus stays usable.** Enter submits from the input; Tab reaches the checkbox and Retry; Space toggles the checkbox. Retry returns focus to the search input before the Retry button disappears.

This example intentionally clears old results while loading. Retaining previous results can also be useful, but label them as previous results and distinguish refreshing from the first load.

## 139. How should reusable behavior be extracted into a custom hook?

**Simple answer:** Extract a behavior with a clear contract, not just a block of code you want to move. The search Hook accepts a submitted request and a search function. It owns synchronization with that function and returns the request state. The screen owns the form, filter, and presentation.

```tsx
const state = useProductSearch(request, search);
```

The `use` prefix signals that the function follows the Rules of Hooks. Two components calling it get independent state, not a shared cache. Pass a stable search function so an unrelated parent render does not unnecessarily restart the Effect.

**Interview answer:** “My custom Hook shares the search behavior, not the form or state between callers.”

## 140. How should a React screen represent loading, empty, error, and success states?

**Simple answer:** Make each outcome explicit. An empty successful response is not an error, and nothing has failed before the first search.

| State | What Ana sees |
|---|---|
| Idle | A prompt to enter a product name. |
| Loading | “Searching for co…” and a busy results region. |
| Empty response | “No matching products. Try another name.” |
| Empty after filtering | “No in-stock matches. Turn off the filter to see all matches.” |
| Success | Result count and a list. |
| Error | A visible failure message and Retry. |

The result type distinguishes idle, loading, success, and error. Empty views are derived from successful data. A persistent polite status region announces progress and counts; a separate alert surfaces a failure. The status region sits outside the busy results region so updates to it are not gated by the results' busy flag.

**Interview answer:** “I model outcomes explicitly and give each empty or error message a useful next step.”

## 141. How should Effects or a data-fetching library prevent request races and handle cancellation?

**Simple answer:** Cancellation asks obsolete work to stop. An ownership check decides which completed work may update the page. Do both.

```text
A: c  starts  ───────────────── finishes last → ignore
B: co starts ── finishes first → show Coffee
```

The Effect creates a separate `AbortController` per run. Cleanup aborts it on replacement or unmount. Both success and failure are checked before publication. The render also checks that a settled result belongs to the current request and search function. That matters during the interval between rendering a replacement and running the previous Effect's cleanup.

This is a submit-based form: typing alone does not retire a submitted search. In a live search, define when input invalidates old results, especially during a debounce delay. For a cache library, include the submitted query and any server-side filters in its query key, and pass its signal to the underlying request when supported. A cache library is not a reason to mix results from different keys.

**Interview answer:** “I bind each outcome to its request and cancel obsolete work where possible.”

## 142. How does server state differ from client UI state when choosing a state-management approach?

**Simple answer:** Server state comes from outside the client and can become stale. User interface (UI) state belongs to the current interaction.

Product results are server state. The draft text and “In stock only” checkbox are local state. This checkbox filters already received products, so it does not need another request. If the server performed that filter, it would belong in the request and cache key instead.

Start with local state for a single screen. Consider a server-state library when you need shared caching, deduplication, freshness policies, or invalidation. Do not mirror cached data into a second global store without a reason.

**Interview answer:** “I keep interaction state local and choose a separate cache policy for remote data.”

## 143. When do memo, useMemo, and useCallback help, and when do they add unnecessary complexity?

| Tool | What it can reuse | Search example |
|---|---|---|
| `memo` | A component render when its props are unchanged, subject to React's own updates | Avoid repeating work in an expensive result row when its parent updates. |
| `useMemo` | A calculation's result while dependencies are unchanged | Reuse a measured expensive filter or sort. |
| `useCallback` | A function reference while dependencies are unchanged | Keep a callback prop stable for a memoized child. |

New objects and functions can defeat a child's prop comparison. The child's own state or context changes still matter. Cache comparisons and dependency maintenance have costs. The small demo filters directly in render, with no claim of a speedup.

**Interview answer:** “Memoization is a performance optimization, not a requirement for correctness.”

## 144. How should React profiling guide rendering optimizations?

**Simple answer:** Reproduce a slow interaction, measure it, change one thing, and repeat the same interaction under the same conditions. Use React DevTools Profiler to inspect commits and identify expensive component work. Use a browser performance recording or network timings if the delay might be outside React.

For example, record typing and toggling the filter on a representative list. If the request is slow but rendering is cheap, memoizing rows will not fix the delay. If many expensive rows render unnecessarily, inspect their props and state ownership before memoizing. Test with representative data and account for development overhead.

**Interview answer:** “I compare the same interaction before and after; render counts alone aren't a measure of latency.”

## 145. How can context value design prevent unnecessary consumer updates?

Consumers update when their provider's value changes according to `Object.is`. A fresh `{ currency, setCurrency }` object has a new identity even if its fields are unchanged. Stabilize that value when useful, and avoid putting rapidly changing draft text into a provider consumed by unrelated rows. Split contexts by responsibility or update frequency when measurement supports it. If dispatch and data have different consumer groups, they can be separate contexts.

**Interview answer:** “I keep high-frequency values local, and I don't make all consumers subscribe to one changing object.”

## 146. How should controlled and uncontrolled form inputs be chosen?

**Simple answer:** A controlled input gets its current value from React; an uncontrolled input keeps it in the document.

The search field uses `value={draft}` with `onChange`; this makes coordinated validation or clearing straightforward. A submit-only field could use `defaultValue` and read `FormData` via a named field when submitted instead. Use `checked` or `defaultChecked` for checkboxes as appropriate. Do not switch between controlled and uncontrolled during a field's lifetime.

**Interview answer:** “I control values the application needs while editing, and consider uncontrolled fields when reading on submit is enough.”

## 147. What can error boundaries catch, and what errors require separate handling?

An error boundary can provide fallback content if a descendant throws during rendering. It does not normally catch errors in event handlers, rejected asynchronous requests, server rendering errors, or errors thrown by the boundary itself. The search Hook catches current request failures and returns an error state. A descendant rendering crash calls for a boundary around the relevant area, not a fake “no results” message.

**Interview answer:** “I handle expected request failures in the request flow and use a boundary for unexpected descendant render failures.”

## 148. How do code splitting and lazy loading reduce initial application work?

Split an optional part, such as rarely opened advanced filters, into a separate module instead of delaying the primary input.

```tsx
const AdvancedFilters = lazy(() => import("./AdvancedFilters.js"));
// Render under <Suspense fallback={<p>Loading filters...</p>}> when opened.
```

The example assumes a bundler that creates a separate chunk and a module with a default export. `Suspense` shows a fallback while that code loads. A rejected lazy import is a rendering error that an error boundary can handle. A spinner for data requested by an ordinary Effect is still explicit application state. This lab does not build or measure split chunks.

## 149. How do SSR, client rendering, hydration, and React Server Components differ?

| Term | What it means |
|---|---|
| Server-side rendering (SSR) | Produce initial HyperText Markup Language (HTML) on the server. |
| Client rendering | Produce the screen in the browser with JavaScript. |
| Hydration | Attach React to matching server-generated markup so interactive components work. |
| React Server Components | Run supported components outside the client bundle in a server/build environment, delivering their rendered result through a framework-supported transport. |

Server Components are not another name for server-rendered HTML. A framework can combine the two. Interactive search inputs and event handlers still need a Client Component. With hydration, keep the first client output consistent with the server's markup. This lab uses client rendering in tests, not a server-rendered application.

## 150. How would you test user behavior and keyboard accessibility with React Testing Library?

Query like a user: find the searchbox by role and “Product name,” Tab to it, type, and press Enter. Check that a loading status appears, then resolve the controlled response and read the results. Test Tab and Space on the stock filter, an error alert and keyboard Retry, and the race by resolving `co` before `c`. Also verify that unmount aborts pending work.

These exercises check roles, focus and keyboard interactions in a simulated Document Object Model (DOM), not what a particular screen reader speaks. Check announcements, visual focus, and navigation in real browsers with assistive technology before production.

## Run the checks

From the repository in PowerShell, with Node.js 22:

```powershell
Set-Location '.\examples\ReactResilientSearch'
npm ci
npm test
```

The [typed example](./examples/ReactResilientSearch/src/SearchScreen.tsx) receives an injected search function. The [interaction tests](./examples/ReactResilientSearch/search.test.mjs) use fake responses and do not contact a server. In an actual client, validate external data before returning products from that function.

## References

- [React: custom Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks), [useEffect](https://react.dev/reference/react/useEffect), [useContext](https://react.dev/reference/react/useContext), and [input](https://react.dev/reference/react-dom/components/input)
- [React: memo](https://react.dev/reference/react/memo), [useMemo](https://react.dev/reference/react/useMemo), [useCallback](https://react.dev/reference/react/useCallback), and [Profiler](https://react.dev/reference/react/Profiler)
- [React: error boundaries](https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary), [lazy](https://react.dev/reference/react/lazy), [hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot), and [Server Components](https://react.dev/reference/rsc/server-components)
- [Testing Library: query priorities](https://testing-library.com/docs/queries/about/#priority) and [user-event](https://testing-library.com/docs/user-event/intro/)
