# JavaScript: what actually runs in the browser?

Ana types `c`, then `co`, into a product search. The newer results arrive first. A moment later, an older response replaces them.

Elsewhere, a click on a button's label seems to disappear. A zero-delay timer prints after a promise callback. Editing a copied filter changes the original.

These are not random browser behaviors. They come from four questions:

1. Which variables and function receiver does this callback use?
2. Which objects are actually shared?
3. When can the callback run?
4. Is this response still allowed to update the page?

We will follow one small product-search lab through those decisions, then connect them to interview answers.

## Follow the four parts

1. [Which values does the callback see?](./JavaScript_Browser_Part_1_of_4_Scope_Closures_And_This.md)
2. [Which objects are shared?](./JavaScript_Browser_Part_2_of_4_Objects_Equality_And_Copies.md)
3. [When does the callback run?](./JavaScript_Browser_Part_3_of_4_Event_Loop_And_Promises.md)
4. [Which result may update the page?](./JavaScript_Browser_Part_4_of_4_Events_Input_And_Stale_Results.md)

## First: JavaScript is not the whole browser

The JavaScript engine executes the language: variables, objects, functions, and promises.

The browser is the **host**. It provides the **DOM (Document Object Model)**, which represents the page as nodes, and facilities such as events, timers, and network requests through `fetch`.

During ordinary page execution, one main-thread JavaScript callback runs at a time. That does **not** mean the entire browser has one thread: networking, rendering infrastructure, and workers involve other machinery.

An expensive synchronous loop still occupies the main thread. A promise does not move that loop to a worker.

Our lab uses JavaScript modules, which run in strict mode. We are not relying on the different global-variable behavior of old-style browser scripts.

## Worked browser story: stop an old search replacing a newer one

### 1. Observe the actual sequence

Suppose the first request is slow:

```text
Ana types "c"  -> request A starts
Ana types "co" -> request B starts
request B finishes -> show "co" results
request A finishes -> naive code incorrectly shows "c" results
```

Each request can complete successfully. The problem is **response ordering**, not necessarily failed networking.

### 2. Know what each fix does

- **Debounce:** wait for a typing pause before starting a search. This reduces starts; it does not order requests already running.
- **AbortController:** request cancellation of obsolete fetch work. It does not undo remote side effects or guarantee that arbitrary asynchronous code will stop.
- **Version guard:** publish results only if the operation still belongs to the latest input.

The final point matters even when abort is unavailable or a test transport ignores it.

### 3. Invalidate old work when input changes, not only when the next request starts

There is a 250-millisecond debounce pause in the lab. If Ana changes the input while an old request is running, that old request becomes obsolete **immediately**.

Waiting until the new request starts would leave a window in which the old results could still appear.

The [search controller](./examples/BrowserJavaScript/search.mjs) increments a version and aborts the previous signal:

```js
function invalidate() {
  version++;
  controller?.abort();
}
```

Each request remembers its version and checks it before publishing success or failure:

```js
const products = await request(query, { signal });
if (current === version && !signal.aborted) {
  onState({ status: "success", query, products });
}
```

The input handler invalidates immediately, cancels the previous debounce timer, and schedules the new search only if the trimmed input is not empty.

### 4. Verify the failure case, not just a fast happy path

The tests deliberately resolve B before A, **while making A ignore abort**. Only B is allowed to publish.

They also check:

- Old success during the debounce waiting period cannot render.
- An obsolete failure cannot replace a newer success.
- A current failure appears as an error state, not an empty success.
- Clearing the input clears results and invalidates pending work.

This proves response ownership, not that every possible browser or network race has been eliminated.

## 101. How do var, let, and const differ in scope, hoisting, and initialization?

**Simple answer:** `var` belongs to the surrounding function; `let` and `const` belong to a block.

```js
function scopeExample() {
  if (true) {
    var shared = "outside the block";
    let local = "inside the block";
  }
  console.log(shared); // "outside the block"
  // Reading local here would throw ReferenceError.
}
```

**Hoisting** describes declarations being processed before their statements execute; the names are not all usable in the same way.

- A `var` binding exists with value `undefined` before its assignment.
- `let` and `const` bindings exist but cannot be accessed before initialization. That interval is the **TDZ (Temporal Dead Zone)**.
- `const` needs initialization at its declaration and does not permit reassignment of the binding.

```js
console.log(label); // undefined
var label = "Ana";

// console.log(query); // ReferenceError if executed here
let query = "co";
```

### Going deeper: const is not deep immutability

```js
const filters = { query: "c" };
filters.query = "co"; // allowed
// filters = {}; // reassignment would throw TypeError
```

Prefer `const` when the binding does not need reassignment and `let` when it does. They make intent clearer; neither prevents mutation through a shared object reference.

**Interview answer:** "var is function-scoped and initialized to undefined early; let and const are block-scoped with a temporal dead zone. const prevents rebinding, not object mutation."

## 102. How do lexical scope and closures affect captured variables?

**Simple answer:** a function can retain access to variables from where it was created. That retained access is a closure.

It captures a **binding**, not necessarily a frozen snapshot:

```js
let query = "c";
const readQuery = () => query;
query = "co";
console.log(readQuery()); // "co"
```

The debounce function retains its timer variable between calls. A later input can clear the timer left by an earlier call.

### Going deeper: callbacks inside a loop

```js
const callbacks = [];
for (let i = 0; i < 3; i++) callbacks.push(() => i);
console.log(callbacks.map(fn => fn())); // [0, 1, 2]
```

`let` supplies separate iteration bindings here. With `var i`, all three callbacks would read the shared final value, producing `[3, 3, 3]`.

Closures can intentionally retain useful state. They can also keep objects alive longer than intended if an event listener or timer continues holding the callback.

**Interview answer:** "Lexical scope follows where code is defined. Closures retain access to those bindings, so later mutations and lifetime matter."

## 103. How is this determined in regular functions, methods, and arrow functions?

**Simple answer:** for ordinary functions, inspect the **call**. For an arrow function, inspect the surrounding scope.

```js
const customer = {
  name: "Ana",
  describe() { return this.name; }
};
console.log(customer.describe()); // "Ana"

const detached = customer.describe;
// detached(); // this is undefined in strict mode; reading name throws
```

An arrow does not create its own `this`:

```js
const owner = {
  name: "Ana",
  makeReader() { return () => this.name; }
};
const read = owner.makeReader();
console.log(read.call({ name: "Ben" })); // "Ana"
```

### Going deeper: browser event listeners

For an ordinary function registered with `addEventListener`, `this` normally refers to the listener's current target. An arrow does not adopt that receiver.

In the lab, the delegated event handler uses `event.target` explicitly, rather than relying on an arrow's `this` to mean "the clicked button."

**Interview answer:** "An ordinary function's this depends on invocation; an arrow inherits it lexically. Detaching a method can lose its receiver."

## 104. How do call, apply, and bind change function invocation?

**Simple answer:** `call` and `apply` invoke now; `bind` returns a function for later.

```js
function describe(prefix, suffix) {
  return `${prefix}${this.name}${suffix}`;
}
const customer = { name: "Ana" };

describe.call(customer, "[", "]");    // "[Ana]"
describe.apply(customer, ["[", "]"]); // "[Ana]"
const later = describe.bind(customer, "[");
later("]");                          // "[Ana]"
```

`call` receives arguments individually; `apply` receives them in an array-like collection. `bind` can also prefill arguments.

### Going deeper: forwarding a callback's receiver

The lab's debounce wrapper is an ordinary function. It uses `callback.apply(this, args)` to forward its invocation receiver and arguments when the timer fires.

These methods do not replace an arrow's lexical `this`. Binding a function also does not execute it immediately.

**Interview answer:** "call invokes with separate arguments; apply invokes with an argument collection; bind creates a receiver-bound function for later."

## 105. How do prototypes and JavaScript classes relate?

**Simple answer:** objects can delegate property lookup to another object, their prototype.

If a property is not on the object itself, lookup continues along the prototype chain until it is found or the chain ends.

```js
class Product {
  constructor(name) { this.name = name; }
  label() { return this.name.toUpperCase(); }
}
const coffee = new Product("Coffee");
console.log(coffee.label()); // "COFFEE"
console.log(Object.getPrototypeOf(coffee) === Product.prototype); // true
```

`name` is an own instance property. The `label` method lives on `Product.prototype`, shared by instances.

### Going deeper: classes have additional rules

JavaScript classes use prototype-based inheritance, but have stricter semantics than a casual constructor rewrite: class bodies are strict, class constructors require `new`, and private fields have their own rules.

An arrow stored as an instance field is normally a per-instance function, not a shared prototype method. Classes are not required for the lab's closure-based search controller.

**Interview answer:** "JavaScript classes organize construction and prototype-based methods; objects still delegate lookup along a prototype chain."

## 106. How do strict equality, coercion, null, and undefined affect comparisons?

**Simple answer:** `===` does not coerce different operand types; `==` can.

```js
"1" === 1;           // false
"1" == 1;            // true
null === undefined;  // false
null == undefined;   // true
```

`undefined` often indicates a missing property, omitted argument, or missing return value. `null` is commonly used as an explicit "no value"; application contracts must define what each means.

Two separate objects are not strictly equal just because their fields look identical:

```js
({ id: 1 }) === ({ id: 1 }); // false
```

### Going deeper: a browser input is text

An input's `.value` is a string. Parse and validate it deliberately if the application needs a number. Do not rely on loose equality to hide a type mismatch.

`NaN === NaN` is false; use `Number.isNaN` for that check. `??` defaults only for null or undefined, whereas `||` also defaults for values such as `0`, `false`, and `""`.

**Interview answer:** "I prefer explicit type handling and strict equality. null and undefined are distinct, and object equality compares identity rather than field contents."

## 107. How do shallow copies, deep copies, and shared references affect object mutation?

**Simple answer:** spreading an object copies its top-level properties, not all nested objects.

```js
const original = { filters: { query: "c" } };
const shallow = { ...original };
shallow.filters.query = "co";
console.log(original.filters.query); // "co"
```

Both top-level objects still point to the same nested `filters`.

For a small update, copy the changed path:

```js
const changed = {
  ...original,
  filters: { ...original.filters, query: "coffee" }
};
```

### Going deeper: structuredClone is useful, not universal

`structuredClone` deeply clones supported data, including cycles. It does not clone functions or DOM nodes and does not preserve arbitrary custom class behavior as a general object copier.

```js
const independent = structuredClone(original);
independent.filters.query = "tea";
console.log(original.filters.query); // still "co"
```

JSON serialization is not a universal deep-copy tool: it loses or changes unsupported values and fails on cycles. JSON means **JavaScript Object Notation**, a data format, not a model of every JavaScript value.

**Interview answer:** "A shallow copy still shares nested references. Copy the changed path or clone supported data intentionally; do not assume all objects can be deeply copied the same way."

## 108. How do the call stack, task queue, and microtask queue determine execution order?

**Simple answer:** the current synchronous work finishes before queued callbacks run.

Run this in the browser lab:

```js
console.log("start");
setTimeout(() => console.log("timer"), 0);
Promise.resolve().then(() => console.log("promise"));
queueMicrotask(() => console.log("microtask"));
console.log("end");
```

For this example, the result is:

```text
start -> end -> promise -> microtask -> timer
```

- The **call stack** records currently executing function calls.
- Promise reactions and `queueMicrotask` callbacks use the microtask queue. Here they run in the order queued.
- The timer schedules a later task. Zero delay does not mean "interrupt the current function."

### Going deeper: rendering and workers

Browsers have task queues/task sources rather than one universal ordering rule across every event source. At a microtask checkpoint, queued microtasks are drained, including new ones enqueued by microtasks, before moving on.

Rendering opportunities fit into the browser's event loop; there is not a guaranteed paint after every callback. Endless synchronous work or an endless microtask chain can delay interaction and rendering.

`await` does not make processor-heavy code parallel. Move suitable heavy work to a worker, split it into smaller tasks, or reduce it. A timer can yield; it does not guarantee an exact execution time.

**Interview answer:** "Synchronous work runs to completion; microtasks run at checkpoints before a later timer task in this example. Scheduling async work is not parallelizing JavaScript."

## 109. How do promises and async/await propagate success and failure?

**Simple answer:** an `async` function returns a promise. Returning a value fulfills it; throwing rejects it.

`await` suspends that function until the value can be used, while its caller can continue. A rejection is thrown at the await point and can be handled with `try/catch`.

```js
async function load(query, signal) {
  const response = await fetch(`/api/products?${new URLSearchParams({ q: query })}`, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return await response.json();
}
```

HTTP means **Hypertext Transfer Protocol**. `fetch` does not normally reject just because the server returns an HTTP 404 or 503. Check `response.ok`.

Parsing the response body is also asynchronous and can fail. The lab then validates the product-list shape before passing it to rendering.

### Going deeper: do not convert every failure to an empty list

An empty successful search is different from a failed search. The lab surfaces current errors and ignores only obsolete results/errors whose input no longer owns the page.

`try { return promise; }` does not catch that promise's later rejection in the same function; use `return await promise` inside the `try` when that local catch must handle it.

Promises do not inherently cancel the underlying work, and an `async` function executes synchronously until its first suspension.

**Interview answer:** "I return or await promise chains so failures propagate, check HTTP status, handle body errors, and distinguish failure from successful empty data."

## 110. When should you use Promise.all, allSettled, race, or any?

**Simple answer:** choose the success condition, not the method name that sounds fastest.

| Method | When it settles | Product-page example |
|---|---|---|
| `Promise.all` | All fulfill, or one rejects | Required product data and price must both succeed. |
| `Promise.allSettled` | Every input settles | Show independent outcomes for optional panels. |
| `Promise.race` | First fulfillment or rejection | Observe the first outcome from competing operations. |
| `Promise.any` | First fulfillment; rejects if all reject | Accept the first successful equivalent data source. |

`all` and `allSettled` keep results in **input order**, not completion order. `any` rejects with `AggregateError` if every input rejects.

### Going deeper: settling is not cancelling

None of these methods cancels losing or unfinished requests. A `race` against a timer can stop your wait while the fetch continues unless you separately cancel it.

They also do not start an inert operation by magic: calling the functions that create the promises starts the relevant work. Bound concurrency when the number of tasks is large.

**Interview answer:** "all requires all successes, allSettled reports every outcome, race picks the first settlement, and any picks the first success. Cancellation is separate."

## 111. How do event propagation, bubbling, and delegation work in the DOM?

**Simple answer:** an event follows a path through the page, allowing a parent listener to handle events from its descendants.

For a bubbling click:

```text
capture: ancestors toward the target
target: the clicked element
bubble: back through ancestors
```

In our result list, each button contains a `span`. Clicking the text can make the span the `event.target`. The list is the listener's `event.currentTarget`.

```js
results.addEventListener("click", event => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("button[data-product-id]");
  if (button && results.contains(button)) {
    selectProduct(button.dataset.productId);
  }
});
```

`selectProduct` represents the action; the actual [app handler](./examples/BrowserJavaScript/app.mjs) updates a visible selection message.

### Going deeper: why delegate here?

The result buttons are rebuilt after searches. A single listener on the stable list still handles the new buttons, without attaching a separate handler to every new item.

Not every event bubbles. `stopPropagation` changes propagation, while `preventDefault` prevents a cancelable default action; they are not synonyms. Across shadow DOM boundaries, retargeting and composed paths require additional care beyond this light-DOM lab.

**Interview answer:** "Delegation handles bubbling descendant events at a stable ancestor. I distinguish target from currentTarget and locate the intended action element."

## 112. How do debouncing and throttling differ for user-input events?

**Simple answer:** debounce waits for a pause; throttle limits how often work may run.

For Ana's search, calls at 0, 100, and 200 milliseconds with a 250-millisecond trailing debounce produce one scheduled call at about 450 milliseconds, if no further input arrives. Timers can run later.

```js
let timer;
function onInput(value) {
  clearTimeout(timer);
  timer = setTimeout(() => search(value), 250);
}
```

This is the core idea; the lab's reusable wrapper also forwards arguments/receiver and supports cancellation.

For pointer or scroll updates, a throttle might allow at most one update per interval while activity continues. The included `throttleLeading` runs the first eligible call and drops intermediate calls; it does **not** add a trailing call.

### Going deeper: timing policies are not interchangeable

Trailing debounce, leading debounce, and leading/trailing throttle behave differently. State the actual policy.

Cancel pending debounce work when clearing or disposing the component. Debounce does not cancel requests that already started and does not prevent stale rendering by itself.

**Interview answer:** "Debounce groups a burst until a pause; throttle bounds update frequency during activity. I specify leading/trailing behavior and clean up scheduled work."

## 113. How should AbortController and response ordering be used to prevent stale fetch results?

**Simple answer:** cancel obsolete work where possible, but independently verify that a result still belongs to the latest input.

The worked example at the start implements both:

1. Input changes: increment version immediately and abort old fetch.
2. Restart the debounce pause.
3. Start the new request with its own controller and remembered version.
4. Check version before publishing success **or failure**.
5. Clear input or dispose: cancel the timer and invalidate pending work.

### Going deeper: do not hide real errors

Aborting a fetch can reject the fetch or later body reading. It does not roll back a server operation. The old version guard makes the obsolete operation irrelevant to the page; a current network, HTTP, parsing, or data-shape error remains visible.

Use the same ownership check for loading indicators and cleanup. An old operation's unconditional `finally { loading = false; }` could hide a newer request's spinner. The lab updates loading through version-owned states instead.

`Promise.race` is not a replacement for this policy, and debounce alone does not establish which response wins.

**Interview answer:** "I invalidate on input change, cancel obsolete requests, and gate all visible completion states by the latest request version."

## Run and inspect the lab

Requires Node.js 22 or later. No external packages or API accounts are needed. API means **Application Programming Interface**.

From the repository in PowerShell:

```powershell
Set-Location '.\examples\BrowserJavaScript'
npm test
npm start
```

Open the loopback address printed by the server, normally `http://127.0.0.1:4173`. Stop it with Ctrl+C after experimenting.

If that port is in use, choose a free port without stopping another service:

```powershell
$env:PORT = '0'
npm start
```

The operating system assigns a port and the server prints the exact address.

Try:

1. Run the event-loop trace and predict the five labels before reading them.
2. Type `c`, wait until searching starts, then type `co`. The server intentionally delays one-character searches longer.
3. Click the text inside a result button. The stable list handles the nested-span click.
4. Search `error`. A simulated HTTP 503 appears as a visible error, not "zero results."
5. Clear the input while work is pending. Old results must not reappear.

- [Browser page](./examples/BrowserJavaScript/index.html)
- [Input and delegated-event wiring](./examples/BrowserJavaScript/app.mjs)
- [Debounce, throttle, fetch validation, and response ownership](./examples/BrowserJavaScript/search.mjs)
- [Dependency-free Node tests](./examples/BrowserJavaScript/search.test.mjs)
- [Loopback-only teaching server](./examples/BrowserJavaScript/server.mjs)

**Verified:** all 14 Node tests pass. Separate real-browser checks verify the event-loop trace, actual local fetch, nested-span delegation, a visible HTTP error, clearing input, capture/target/bubble order, and stale-result guards even when the injected transport ignores abort.

Node and browsers are different hosts. Passing Node tests alone is not proof of browser event-loop or DOM behavior; that is why the browser was checked separately.

**Scope:** this is a small learning lab, not a production storefront, benchmark, or compatibility matrix. The server simulates delays and serves fixed fake products. It has no authentication or persistence and binds only to loopback. Browser checks were performed during preparation, not implemented as an installed browser-test framework. The temporary verification server was stopped afterward.

## Interview recap

| Question | Short answer |
|---|---|
| How do var, let, and const differ in scope, hoisting, and initialization? | Function versus block scope; undefined initialization versus a temporal dead zone; const prevents rebinding. |
| How do lexical scope and closures affect captured variables? | Functions retain access to bindings from their definition environment. |
| How is this determined in regular functions, methods, and arrow functions? | Ordinary invocation sets the receiver; arrows retain lexical this. |
| How do call, apply, and bind change function invocation? | Invoke now with individual/collected arguments, or create a bound function for later. |
| How do prototypes and JavaScript classes relate? | Class methods participate in prototype-based property lookup. |
| How do strict equality, coercion, null, and undefined affect comparisons? | Prefer explicit type handling; distinguish missing values and object identity. |
| How do shallow copies, deep copies, and shared references affect object mutation? | Top-level copying still shares nested objects; clone or copy the changed path deliberately. |
| How do the call stack, task queue, and microtask queue determine execution order? | Current synchronous work finishes; microtasks run at checkpoints before a later timer task in the demonstrated trace. |
| How do promises and async/await propagate success and failure? | Return/await promises, catch rejection, check HTTP status, and surface parsing/data failures. |
| When should you use Promise.all, allSettled, race, or any? | All successes, all outcomes, first settlement, or first success; cancellation remains separate. |
| How do event propagation, bubbling, and delegation work in the DOM? | A stable ancestor can handle bubbling events from dynamically created descendants. |
| How do debouncing and throttling differ for user-input events? | Wait for a pause versus limit frequency; specify edge behavior. |
| How should AbortController and response ordering be used to prevent stale fetch results? | Invalidate immediately, request cancellation, and gate visible completion by the latest version. |

## References

- [MDN: JavaScript execution model and host environments](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Execution_model)
- [MDN: let and the temporal dead zone](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/let)
- [MDN: closures](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Closures)
- [MDN: this and invocation](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/this)
- [MDN: prototype inheritance](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Inheritance_and_the_prototype_chain)
- [MDN: equality comparisons](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Equality_comparisons_and_sameness)
- [MDN: structuredClone](https://developer.mozilla.org/en-US/docs/Web/API/Window/structuredClone)
- [MDN: promises and concurrency methods](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise)
- [MDN: microtasks](https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide)
- [MDN: DOM events and bubbling](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting/Event_bubbling)
- [MDN: debounce](https://developer.mozilla.org/en-US/docs/Glossary/Debounce)
- [MDN: throttle](https://developer.mozilla.org/en-US/docs/Glossary/Throttle)
- [MDN: using fetch and cancellation](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch)
