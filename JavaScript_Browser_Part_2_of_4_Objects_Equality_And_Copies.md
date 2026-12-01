# JavaScript: what actually runs in the browser? | Part 2/4

Ana copies her search filters. Editing the copy changes the original. Why?

105\. How do prototypes and classes relate?

A prototype is an object another object uses as a fallback for property lookup. If a property is missing, JavaScript searches the prototype chain.

A class defines how to create instances and share methods through that mechanism.

📝 Example:
class Product {
  constructor(name) { this.name = name; }
  label() { return this.name.toUpperCase(); }
}
const coffee = new Product("Coffee");
coffee.label(); // "COFFEE"

coffee owns its name. It does NOT own label: JavaScript finds that method on Product.prototype.

Classes use prototypes; they are not a competing inheritance model. Class bodies are strict, and class constructors require new.

106\. What do equality and coercion mean?

Coercion means automatic type conversion.
=== compares without converting operand types; == may convert them:
"1" === 1 → false
"1" == 1 → true

undefined is the value of a missing property, or of let selected; after that declaration runs. null is a value you can assign to explicitly represent "nothing."

let selected;
selected === undefined → true
selected = null;
selected === null → true

null === undefined → false
null == undefined → true

For objects, === checks whether both refer to the SAME object, not whether their fields match. Prefer === and deliberate input conversion.

107\. Shallow copy, deep copy, or shared reference?

Assignment shares the same object. A shallow copy creates a new outer object but shares nested objects. A deep copy also duplicates supported nested data.

📝 Example:
const original = { filters: { query: "c" } };
const alias = original;
const copy = { ...original };
const deep = structuredClone(original);
copy.filters.query = "co";

original.filters.query → "co"
alias.filters.query → "co"
deep.filters.query → "c"

The shallow copy still shares filters; the deep copy does not.
structuredClone cannot clone functions or DOM (Document Object Model) nodes, and does not preserve arbitrary custom class behavior.

📌 Interview takeaway:
"Classes use prototypes; equality can test identity; copying the outside does not copy everything inside."

➡️ Next: why a promise prints before a zero-delay timer.

Examples and deeper explanations:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/JavaScript_Browser_Execution.md

#JavaScript #WebDevelopment #InterviewPrep
