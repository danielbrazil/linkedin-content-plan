# Type-safe API boundaries with TypeScript | Part 3/4

A reusable API (Application Programming Interface) client should preserve a checked type, not let callers invent one.

120\. What do generics preserve?

A generic connects types across inputs and outputs.

Our fetchValidated<T> takes a parser:
parse: (value: unknown) => T
and returns Promise<T>.

Pass parseOrder, which validates and returns Order: the result is Promise<Order>.

The parser checks real values. The generic preserves the relationship.

A constraint states what an input must provide:
function readId<T extends { id: number }>(
  value: T
): number {
  return value.id;
}

Additional fields are allowed; a string id is rejected.

Writing fetchSomething<Order>() alone does NOT prove the response is an Order.

121\. keyof, indexed access, or mapped type?

They derive related types from a model:

• keyof Order: its allowed keys, such as "id" and "totalCents".
• Order["totalCents"]: that property's type, number.
• A mapped type builds properties from keys:
type FieldErrors<T> = {
  [K in keyof T]?: string;
};

📝 Example:
function getField<T, K extends keyof T>(
  value: T, key: K
): T[K] {
  return value[key];
}

getField(order, "totalCents") returns number.
getField(order, "missing") is a compile-time error.

These are type-level tools, not runtime lists of valid fields.

122\. What do utility types actually do?

• Partial<T>: make top-level properties optional.
• Pick<T, K>: keep selected keys.
• Omit<T, K>: exclude selected keys.
• Record<K, V>: describe values V at keys K.
• Readonly<T>: prohibit property assignment through that typed reference.

📝 Example:
type Summary =
  Pick<Order, "id" | "totalCents">;
type NotePatch = Partial<Pick<Order, "note">>;
type Labels =
  Record<"loading" | "success" | "error", string>;

Summary describes two fields; it does not remove other fields from an existing object.

Readonly does not freeze runtime objects or recursively protect nested data. Partial is shallow too.

📌 Interview takeaway:
"Generics preserve relationships; derived types reduce duplication. Neither validates or sanitizes external data."

➡️ Next: missing fields, null, assertions, and real boundary validation.

Worked example and executable checks:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/TypeScript_Type_Safe_Api_Boundaries.md

#TypeScript #WebDevelopment #InterviewPrep
