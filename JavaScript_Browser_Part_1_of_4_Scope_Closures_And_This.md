# JavaScript: what actually runs in the browser? | Part 1/4

Ana types "c", then "co" into a search box. Which value will a delayed callback read?

Start with variables and function calls, not "JavaScript is unpredictable."

101\. var, let, or const?

var belongs to the surrounding function. let and const belong to a block.

Before assignment, a var binding reads as undefined. Reading let or const before initialization throws: this is the Temporal Dead Zone.

const prevents reassignment, not object mutation:
const filters = { query: "c" };
filters.query = "co"; // allowed

Prefer const for stable bindings; let when reassignment is needed.

102\. What does a closure remember?

A closure retains access to bindings where the function was created, not necessarily a frozen value.

📝 Example:
let query = "c";
const read = () => query;
query = "co";
read(); // "co"

A debounce callback uses a closure to remember its previous timer.

In a loop, let can give each iteration its own binding: delayed callbacks return 0, 1, 2. With one shared var binding, they can all read the final value, 3.

103\. What determines this?

For a regular function, inspect the call:
customer.describe() uses customer as this.

Detach it with const fn = customer.describe, then call fn(): in strict mode, this is undefined, not customer.

An arrow inherits this from its surrounding scope. It does not mean "the object that contains this arrow."

In a browser event handler, prefer explicit event.target or event.currentTarget when discussing clicked elements.

104\. call, apply, or bind?

• call invokes now, with separate arguments.
• apply invokes now, with arguments in an array-like collection.
• bind returns a function for later; it can prefill arguments too.

📝 Example:
describe.call(ana, "[", "]");
describe.apply(ana, ["[", "]"]);
const later = describe.bind(ana, "[");
later("]");

call, apply, and bind cannot replace an arrow's lexical this.

📌 Interview takeaway:
"I check the binding a callback captures and the way it is invoked before blaming timing."

➡️ Next: why a copied filter can still change the original.

Examples and deeper explanations:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/JavaScript_Browser_Execution.md

#JavaScript #WebDevelopment #InterviewPrep
