# Type-safe API boundaries with TypeScript | Part 4/4

Ana's order arrives with totalCents: "2000".
A type assertion cannot turn that string into a number.

123\. Missing, null, or undefined?

strictNullChecks keeps null and undefined distinct from required values such as number.

note?: string | null means the property may be absent, a string, or null. Reading a missing note yields undefined.

With exactOptionalPropertyTypes enabled, note: undefined is not allowed unless explicitly included in the property's value type.

Our chosen contract:
• Missing note: not supplied.
• null: explicit absence.
• "": an actual empty string.

JSON (JavaScript Object Notation) has no undefined value. Define absence deliberately; do not silently treat every missing value as an empty string.

124\. satisfies, as, or !?

• satisfies checks static compatibility while retaining the expression's inferred type.
• as tells the compiler to treat a value as a type.
• ! removes null/undefined from the static type at that use.

📝 Example:
const labels = {
  loading: "Loading",
  success: "Loaded",
  error: "Failed"
} satisfies Record<
  "loading" | "success" | "error", string
>;

The compiler checks those keys and values. But raw as Order does not inspect raw, and selected! does not stop selected being null.

None is a runtime validator.

125\. What does validation add?

A schema defines allowed structure, types, and constraints. Runtime validation executes checks against the actual input.

Our client:
1. Checks the HTTP (Hypertext Transfer Protocol) response status.
2. Reads the body as unknown.
3. Validates a positive integer id, a non-negative safe-integer total, and the optional note.
4. Builds a clean Order or exposes an error state.

📝 Example:
{ id: 106, totalCents: "2000" }
→ loading → error: total must be an integer.

{ id: 106, totalCents: 2000 }
→ loading → success: 2000 cents.

No automatic conversion or silent zero fallback.

The lab uses a small handwritten parser, discards extra fields, and tests invalid inputs. Larger contracts can use schema libraries.

Validation does not replace server authorization or business rules.

📌 Interview takeaway:
"Validate at the boundary; preserve the verified contract with types inside the application."

Worked example and executable checks:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/TypeScript_Type_Safe_Api_Boundaries.md

#TypeScript #WebDevelopment #InterviewPrep
