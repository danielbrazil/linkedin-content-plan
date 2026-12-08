# Type-safe API boundaries with TypeScript | Part 1/4

Ana opens order 106. The API (Application Programming Interface) sends:
{ "id": 106, "totalCents": "2000" }

Our code expects a number. Does TypeScript make that response safe?

114\. What does TypeScript actually check?

It checks code against the types it knows BEFORE execution. Ordinary type declarations disappear from the JavaScript output; they do not inspect server responses.

📝 Example:
const raw: unknown = {
  id: 106, totalCents: "2000"
};
const order = raw as Order;
order.totalCents + 100; // "2000100"

Here Order declares totalCents as number. The assertion tells the compiler to trust us, but the value remains text. + concatenates instead of adding.

Receive external data as unknown, check it at runtime, THEN use the trusted model.

115\. unknown, any, or never?

• unknown: the value is unverified. Narrow it before accessing fields.
• any: checking is bypassed for operations on that value; mistakes can compile.
• never: no value should be possible, such as an unreachable state after exhaustive handling.

📝 Example:
function label(value: unknown): string {
  if (typeof value === "string") {
    return value.toUpperCase();
  }
  return "Not text";
}

The check makes the string operation safe. Replacing unknown with any would remove that requirement, not add protection.

116\. Interface or type alias?

Both can describe object shapes.

interface Order {
  id: number;
  totalCents: number;
}

Use an interface for an extendable object contract. Interfaces support declaration merging: compatible same-name declarations can contribute to one contract.

A type alias can also name unions, tuples, and other type expressions:
type Outcome = "success" | "error";

Aliases cannot be reopened through declaration merging. Neither choice validates data or changes runtime performance.

📌 Interview takeaway:
"TypeScript checks assumptions in code. Runtime validation checks whether incoming values satisfy them."

➡️ Next: model loading, success, and failure without contradictory flags.

Worked example and executable checks:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/TypeScript_Type_Safe_Api_Boundaries.md

#TypeScript #WebDevelopment #InterviewPrep
