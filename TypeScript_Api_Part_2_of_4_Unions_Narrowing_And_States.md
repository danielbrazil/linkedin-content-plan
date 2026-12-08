# Type-safe API boundaries with TypeScript | Part 2/4

Can an order screen be "loading" and "successful without data" at the same time?

Separate flags allow confusing combinations. Model the intended alternatives instead.

117\. Union or intersection?

A union, A | B, means an alternative: a value may satisfy A or B.
type Identifier = string | number;

An intersection, A & B, must satisfy BOTH:
type CorrelatedOrder =
  Order & { requestId: string };

It needs the order fields AND a request identifier. & describes constraints; it does not merge objects at runtime. Conflicting field types can make a field impossible.

118\. What is narrowing?

Narrowing is the compiler refining possible types along a code path after a check.

📝 Example:
function show(value: string | number) {
  if (typeof value === "string") {
    return value.toUpperCase();
  }
  return value.toFixed(0);
}

typeof is a type guard: an actual runtime check.

A custom predicate, such as isRecord(value): value is Record<string, unknown>, tells TypeScript what a true result establishes.

Its implementation must really check that claim. "It is an object" does NOT prove "it is a valid Order." Check null, arrays, and the required fields too.

119\. How do we model and handle every state?

A discriminated union gives each alternative a distinct tag:

type LoadState<T> =
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; message: string };

Checking state.status === "success" makes state.data available. An error state has a message instead.

For exhaustive handling, switch on status and pass the default branch to:

function assertNever(value: never): never {
  throw new Error("Unexpected state");
}

Handle all tags: the default value is never. Add "cancelled" without a case: it is no longer never, so the compiler reports the missing handling.

A switch alone is not the guarantee; the never check makes it explicit.

Our complete lab also includes an idle state before a request starts.

📌 Interview takeaway:
"Unions model alternatives, guards narrow them, and a never check exposes unhandled states."

➡️ Next: reusable clients that preserve types without pretending to validate them.

Worked example and executable checks:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/TypeScript_Type_Safe_Api_Boundaries.md

#TypeScript #WebDevelopment #InterviewPrep
