# Type-safe API boundaries with TypeScript

Ana opens order 106. The server response looks reasonable:

```json
{ "id": 106, "totalCents": "2000" }
```

But our application expects `totalCents` to be a **number**, not text.

An API (Application Programming Interface) boundary is where data crosses from another system into our application. Writing `as Order` does not inspect that response, convert `"2000"` to `2000`, or protect the next calculation.

The practical answer is:

> Receive external data as `unknown`, validate it at runtime, then let TypeScript preserve the checked contract through application code.

This article follows that one response from an untrusted value to a validated order and an explicit success or error state.

## Follow the four parts

1. [What does TypeScript actually guarantee?](./TypeScript_Api_Part_1_of_4_Compile_Time_And_Trust.md)
2. [Model alternatives and handle every state](./TypeScript_Api_Part_2_of_4_Unions_Narrowing_And_States.md)
3. [Reuse types without losing relationships](./TypeScript_Api_Part_3_of_4_Generics_Keys_And_Utilities.md)
4. [Validate the boundary, not just the annotation](./TypeScript_Api_Part_4_of_4_Null_Assertions_And_Validation.md)

## Worked example: an annotation is not validation

### 1. Define the contract we actually need

```ts
interface Order {
  id: number;
  totalCents: number;
  note?: string | null;
}
```

For this example:

- `id` must be a positive safe integer.
- `totalCents` must be a non-negative safe integer, including zero.
- `note` may be absent, a string, or null. A present undefined value is rejected.
- Unknown extra fields are discarded, not copied into the application model.

These are our chosen rules, not rules inferred automatically from the interface.

### 2. Compare the unsafe and validated paths

An unsafe assertion can allow this:

```ts
const raw: unknown = { id: 106, totalCents: "2000" };
const assumed = raw as Order;
console.log(assumed.totalCents + 100); // "2000100", not 2100
```

The compiler trusts the assertion. JavaScript still sees a string, so `+` concatenates.

The validated path is different:

```ts
const response = await fetch(url);
if (!response.ok) throw new Error(`HTTP ${response.status}`);
const raw: unknown = await response.json();
const order = parseOrder(raw);
```

HTTP means **Hypertext Transfer Protocol**. JSON means **JavaScript Object Notation**, the response's data format. Reading JSON parses syntax, not our business contract.

`parseOrder` checks the value and constructs a new `Order`. For `"2000"`, it throws an explicit error. It does not silently coerce the field or substitute zero.

### 3. Preserve a clear state sequence

```text
Response: totalCents = "2000"
loading -> error
"Could not load order: Order.totalCents must be a non-negative safe integer"

Response: totalCents = 2000
loading -> success
"Order 106: 2000 cents"
```

This is the actual behavior of the [console demo](./examples/TypeSafeApi/src/demo.ts). It injects fake responses; it never contacts an external service.

### 4. Keep checks at the right layer

- **Compiler:** field names, nullable values, allowed state shapes, generic relationships.
- **Runtime parser:** actual response fields, types, and numeric constraints.
- **Application:** display failures explicitly; do not pretend invalid data is a successful empty result.
- **Server:** enforce authorization and business rules independently. Client types and validation do not replace them.

## 114. What does TypeScript check at compile time, and what remains unchecked at runtime?

**Simple answer:** TypeScript checks whether your code is consistent with the types it knows. It does not automatically verify values arriving from the outside world.

```ts
const totalCents: number = 2000;
// const wrong: number = "2000"; // compile-time error
```

Ordinary type annotations, interfaces, and type aliases are erased when producing JavaScript. They do not generate response validators.

### Going deeper: a successful build has a boundary

A server can send invalid data even if both applications compiled yesterday. The response could come from a different deployment, an old cache, or a broken integration.

TypeScript also cannot infer domain rules from `number`: negatives and fractions are numbers too. Our parser checks those separately.

**Interview answer:** "TypeScript checks static assumptions in code; runtime checks establish whether external values satisfy those assumptions."

## 115. When should you use unknown, any, or never?

**Simple answer:** use `unknown` when the value is not yet established, avoid `any` when you need checking, and use `never` for impossible cases.

| Type | Meaning | Example |
|---|---|---|
| `unknown` | Could be anything; inspect before using it. | An unvalidated response body. |
| `any` | Bypass checking for operations on this value. | A tightly isolated legacy integration, with acknowledged loss of safety. |
| `never` | No possible value should reach here. | A fully handled state switch's default branch. |

```ts
function describe(value: unknown): string {
  if (typeof value === "string") return value.toUpperCase();
  return "Not text";
}
```

Accessing `value.totalCents` without narrowing an `unknown` value is rejected. Doing so through `any` can compile and still fail at runtime.

### Going deeper: never is not a fallback value

`never` is not another spelling of null or undefined. A function that always throws can return `never` because it never returns a value normally.

**Interview answer:** "unknown preserves the need to check, any opts out of checking, and never represents an unreachable or impossible value."

## 116. When should you choose an interface rather than a type alias?

**Simple answer:** both can describe object shapes. An interface is useful for extendable object contracts; a type alias can name objects and also unions, tuples, and other type expressions.

```ts
interface Order {
  id: number;
  totalCents: number;
}

interface DetailedOrder extends Order {
  note: string;
}

type OrderId = number;
type Outcome = "success" | "error";
```

Interfaces support declaration merging: compatible declarations with the same name can contribute to one interface. Type aliases cannot be reopened that way.

### Going deeper: this is not about runtime speed

Both are erased; choosing one does not make a response safer or faster. Both participate in TypeScript's structural checking: compatible shape matters, not merely the declared name.

We use an interface for `Order` and a type alias for the alternatives in `LoadState<T>`. That is a readable choice, not a requirement that every object must use an interface.

**Interview answer:** "I use interfaces for extendable object contracts and aliases for unions or composed type expressions; neither validates runtime data."

## 117. How do union and intersection types express different constraints?

**Simple answer:** a union accepts an alternative; an intersection requires all the combined constraints.

```ts
type Identifier = string | number;
type CorrelatedOrder = Order & { requestId: string };
```

`Identifier` can be a string **or** a number. `CorrelatedOrder` must have the order fields **and** a string request identifier.

### Going deeper: the operators do not merge runtime objects

`&` describes a type requirement; it does not copy properties into an object. Conflicting requirements can make a field impossible, such as a field required to be both a string and a number.

With a union, only operations safe for the current known possibilities are allowed. Narrow the value before using members specific to one alternative.

**Interview answer:** "A union models alternatives; an intersection requires a value to satisfy every constituent type."

## 118. How do control-flow narrowing, type guards, and type predicates work?

**Simple answer:** runtime checks let TypeScript refine the possible type along a code path.

```ts
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" &&
    value !== null &&
    !Array.isArray(value);
}
```

- A **type guard** is a check such as `typeof value === "string"`.
- **Control-flow narrowing** is the compiler following guards, returns, and branches to refine what is known.
- A **type predicate**, such as `value is Record<string, unknown>`, declares what a true result establishes.

After `isRecord(raw)`, individual fields are still unknown. Knowing "this is an object" does not prove "this is an order."

### Going deeper: predicates can lie

TypeScript does not prove that your custom predicate correctly checks everything it claims. A function annotated `value is Order` but returning true unconditionally would create false confidence.

Our parser performs field checks and builds a fresh object rather than asserting `as Order`. Tests exercise rejected values too.

**Interview answer:** "Guards inspect runtime values; control flow narrows their static types. A custom predicate is only as trustworthy as its implementation."

## 119. How do discriminated unions support exhaustive handling of application states?

**Simple answer:** give each alternative a distinct literal tag, then narrow by that tag.

```ts
type LoadState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; message: string };
```

Unlike independent `loading`, `data?`, and `error?` fields, this model makes the intended combinations explicit.

```ts
function assertNever(value: never): never {
  throw new Error(`Unexpected state: ${JSON.stringify(value)}`);
}

function describeState(state: LoadState<Order>): string {
  switch (state.status) {
    case "idle": return "No order requested";
    case "loading": return "Loading order...";
    case "success": return `Order ${state.data.id}: ${state.data.totalCents} cents`;
    case "error": return `Could not load order: ${state.message}`;
    default: return assertNever(state);
  }
}
```

### Going deeper: exhaustiveness needs an explicit check

Add a `"cancelled"` alternative without handling it: `state` is no longer `never` in the default branch, so the compiler rejects that call.

A switch alone does not universally guarantee exhaustiveness. The `never` check makes this requirement explicit.

This model still does not validate states arriving from external data. Construct trusted internal states after the boundary check.

**Interview answer:** "A discriminant selects the state shape; a never check makes missing alternatives visible when the union grows."

## 120. How do generics and generic constraints preserve useful relationships between types?

**Simple answer:** a generic type parameter connects related inputs and outputs without discarding their types.

```ts
async function fetchValidated<T>(
  url: string,
  parse: (value: unknown) => T,
  fetchImpl: typeof fetch = fetch
): Promise<T> {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  return parse(value);
}
```

Pass `parseOrder`, which returns `Order`, and the result is `Promise<Order>`. The parser supplies both the runtime check and the relationship to the return type.

A constraint limits what a generic input must provide:

```ts
function readId<T extends { id: number }>(value: T): number {
  return value.id;
}
```

Extra properties remain allowed. A string `id` does not satisfy this constraint.

### Going deeper: generic syntax is not a validator

A helper that merely returns `response.json() as Promise<T>` lets the caller choose a type without evidence. Writing `fetchSomething<Order>()` does not check the server response.

**Interview answer:** "Generics preserve a relationship; constraints specify what is required. Neither replaces runtime validation."

## 121. How do keyof, indexed-access types, and mapped types support reusable models?

**Simple answer:** these operators derive related types from an existing model instead of repeating field names and types manually.

```ts
type OrderKey = keyof Order; // "id" | "totalCents" | "note"
type Total = Order["totalCents"]; // number
type FieldErrors<T> = { [K in keyof T]?: string };

function getField<T, K extends keyof T>(value: T, key: K): T[K] {
  return value[key];
}
```

- `keyof T`: the allowed property keys.
- `T[K]`: the type of the selected property.
- A **mapped type**: builds properties by iterating over keys at the type level.

```ts
const total = getField(order, "totalCents"); // number
// getField(order, "missing"); // compile-time error
```

### Going deeper: there is no runtime key list generated here

`keyof Order` does not produce an array of strings. These are compiler operations; actual key enumeration and field validation still require runtime code.

**Interview answer:** "keyof limits keys, indexed access preserves a property's type, and mapped types derive consistent related models."

## 122. When are Partial, Pick, Omit, Record, and Readonly useful?

**Simple answer:** utility types transform existing types for a particular purpose.

| Utility | What it describes | Our use |
|---|---|---|
| `Partial<T>` | All top-level properties optional. | A note update can omit unchanged fields. |
| `Pick<T, K>` | Keep selected keys. | An order summary with identifier and total. |
| `Omit<T, K>` | Leave out selected keys. | A model that does not expose a note. |
| `Record<K, V>` | Values of type V at keys K. | Labels for each finite state name. |
| `Readonly<T>` | Top-level properties cannot be assigned through that typed reference. | A compile-time read-only view. |

```ts
type Summary = Pick<Order, "id" | "totalCents">;
type WithoutNote = Omit<Order, "note">;
type NotePatch = Partial<Pick<Order, "note">>;
type Snapshot = Readonly<Order>;
```

For this chosen patch contract, missing note means "leave it unchanged"; null means "clear it." The server must implement those semantics.

### Going deeper: a transformed type is not transformed data

`Omit<Order, "note">` does not remove a property from an existing object at runtime. `Readonly` does not call `Object.freeze`, prevent writes through other aliases, or recursively freeze nested objects. `Partial` is shallow too.

`Record<"idle" | "loading", string>` requires both known keys. `Record<string, string>` is not proof that every arbitrary string lookup exists at runtime; unchecked indexed access needs care.

**Interview answer:** "Utilities reduce repeated model declarations, but they neither sanitize objects nor create runtime immutability."

## 123. How do strictNullChecks and optional properties affect API contracts?

**Simple answer:** `strictNullChecks` distinguishes null and undefined from ordinary required values. An optional property permits the property to be absent.

```ts
interface Order {
  id: number;
  totalCents: number;
  note?: string | null;
}
```

These inputs are intentionally different:

```json
{ "id": 106, "totalCents": 2000 }
{ "id": 106, "totalCents": 2000, "note": null }
{ "id": 106, "totalCents": 2000, "note": "" }
```

Missing note, explicit absence, and an empty string are not automatically interchangeable.

### Going deeper: optional does not always mean explicit undefined is allowed

With `exactOptionalPropertyTypes: true`, `note?: string | null` allows omission, but not writing `note: undefined`.

Reading an optional property can still produce undefined. `note: string | undefined`, in contrast, requires the property to exist, even if its value is undefined.

JSON has no undefined value. Our parser preserves missing/null/string distinctions and rejects a present undefined in direct JavaScript inputs.

**Interview answer:** "I define absence deliberately and align compiler options, runtime validation, and the server's contract."

## 124. How do satisfies, type assertions, and non-null assertions differ in safety?

**Simple answer:** `satisfies` checks compatibility while retaining the expression's inferred type; assertions tell the compiler to trust you.

```ts
const labels = {
  idle: "Not started",
  loading: "Loading",
  success: "Loaded",
  error: "Failed"
} satisfies Record<LoadState<Order>["status"], string>;
```

For this object literal, the compiler checks the required keys and their value types.

Compare:

- `satisfies SomeType`: check the expression's compatibility.
- `value as SomeType`: assert a type without checking the actual runtime value.
- `value!`: remove null/undefined from the static type at that use, without a runtime check.

### Going deeper: none is an external-data parser

`raw as Order` cannot convert a numeric string. `selected!` cannot stop selected from being null. `satisfies` is useful for trusted literals, but it does not inspect an incoming response.

Assertions have legitimate uses when independent evidence exists, but do not use them to conceal missing boundary checks.

**Interview answer:** "satisfies checks a static relationship; assertions override what the compiler assumes. None validates external data."

## 125. How should runtime schema validation complement TypeScript at an external-data boundary?

**Simple answer:** check actual structure and values before treating external data as your application model.

A **schema** is a set of allowed fields, types, and constraints. The lab implements its small schema manually:

```ts
function parseOrder(value: unknown): Order {
  if (!isRecord(value)) throw new TypeError("Order must be an object");
  if (typeof value.id !== "number" || !Number.isSafeInteger(value.id) || value.id <= 0) {
    throw new TypeError("Order.id must be a positive safe integer");
  }
  if (typeof value.totalCents !== "number" ||
      !Number.isSafeInteger(value.totalCents) || value.totalCents < 0) {
    throw new TypeError("Order.totalCents must be a non-negative safe integer");
  }
  const order: Order = { id: value.id, totalCents: value.totalCents };
  if ("note" in value) {
    if (value.note !== null && typeof value.note !== "string") {
      throw new TypeError("Order.note must be a string or null when present");
    }
    order.note = value.note;
  }
  return order;
}
```

`isRecord` is defined in question 118. Notice that the checks are executable JavaScript, not just type syntax.

### Going deeper: choose and test the policy

This parser rejects malformed required values, validates the optional field when present, and constructs a clean result. Extra fields are accepted at input and discarded at output; that policy is explicit.

For larger nested contracts, a schema library can reduce manual duplication. Still decide how unknown fields, coercion, defaults, and errors should behave. A misleading custom predicate or incorrectly configured schema remains a bug.

Validate network responses, persisted browser data, configuration, and other untrusted inputs at their boundaries. Validation does not establish authorization, freshness, or whether the business action is permitted.

**Interview answer:** "Runtime validation establishes the contract; TypeScript then helps preserve it inside the application."

## Run the checks and the worked example

Requires Node.js 22 or later and npm. From the repository in PowerShell:

```powershell
Set-Location '.\examples\TypeSafeApi'
npm ci
npm test
npm run demo
```

`npm ci` restores the compiler version recorded in the lockfile. No credentials or external application services are needed; package restoration requires registry access.

- [Validated order client and reusable types](./examples/TypeSafeApi/src/orders.ts)
- [Console demonstration](./examples/TypeSafeApi/src/demo.ts)
- [Compile-time contract checks](./examples/TypeSafeApi/checks/contracts.ts)
- [Runtime tests](./examples/TypeSafeApi/tests/orders.test.mjs)
- [Strict compiler configuration](./examples/TypeSafeApi/tsconfig.json)

The compiler checks include 13 deliberately rejected cases marked `@ts-expect-error`. A directive fails if the expected diagnostic disappears. This is how we check that missing keys, invalid states, null assignments, and unsafe optional properties stay rejected. These files are checked without emission and never run.

**Verified:** the strict type checks and build pass, all 12 runtime tests pass, and the demo prints the error/success outcomes shown above.

The compiled example uses Web-platform `fetch`/`Response` types available in Node.js 22. Its TypeScript source does not import Node-specific modules; the Node test runner is used from JavaScript tests.

**Scope:** this is a console/client learning example, not a deployed service, browser interface, schema-library comparison, or concurrent-request controller. Fetch is injected in tests and the demo; there are no live HTTP calls. Request ordering and cancellation are separate concerns covered in the previous JavaScript series.

## Interview recap

| Question | Short answer |
|---|---|
| What does TypeScript check at compile time, and what remains unchecked at runtime? | Static consistency; external values still need executable checks. |
| When should you use unknown, any, or never? | Unverified input, explicit checking escape hatch, or impossible case. |
| When should you choose an interface rather than a type alias? | Extendable object contracts versus unions and other type expressions; both can model objects. |
| How do union and intersection types express different constraints? | Alternatives versus all constraints together. |
| How do control-flow narrowing, type guards, and type predicates work? | Runtime checks refine possible types along code paths; predicates must be truthful. |
| How do discriminated unions support exhaustive handling of application states? | Literal tags narrow shapes; a never check exposes unhandled alternatives. |
| How do generics and generic constraints preserve useful relationships between types? | Connect inputs/outputs while requiring only the needed structure. |
| How do keyof, indexed-access types, and mapped types support reusable models? | Derive allowed keys, property types, and related object types. |
| When are Partial, Pick, Omit, Record, and Readonly useful? | Describe optional fields, subsets, exclusions, keyed values, and read-only views. |
| How do strictNullChecks and optional properties affect API contracts? | Distinguish required values, omission, null, and undefined deliberately. |
| How do satisfies, type assertions, and non-null assertions differ in safety? | Compatibility checking versus compiler trust; none checks external values. |
| How should runtime schema validation complement TypeScript at an external-data boundary? | Establish the contract at runtime, then preserve it with static types. |

## References

- [TypeScript Handbook: everyday types, interfaces, aliases, and assertions](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html)
- [TypeScript Handbook: narrowing and exhaustiveness](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
- [TypeScript Handbook: object types, unions, and intersections](https://www.typescriptlang.org/docs/handbook/2/objects.html)
- [TypeScript Handbook: generics and constraints](https://www.typescriptlang.org/docs/handbook/2/generics.html)
- [TypeScript Handbook: keyof](https://www.typescriptlang.org/docs/handbook/2/keyof-types.html)
- [TypeScript Handbook: indexed-access types](https://www.typescriptlang.org/docs/handbook/2/indexed-access-types.html)
- [TypeScript Handbook: mapped types](https://www.typescriptlang.org/docs/handbook/2/mapped-types.html)
- [TypeScript Handbook: utility types](https://www.typescriptlang.org/docs/handbook/utility-types.html)
- [TypeScript configuration: strictNullChecks](https://www.typescriptlang.org/tsconfig/strictNullChecks.html)
- [TypeScript configuration: exactOptionalPropertyTypes](https://www.typescriptlang.org/tsconfig/exactOptionalPropertyTypes.html)
- [TypeScript 4.9: satisfies](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html)
- [MDN: using fetch and checking response status](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch)
