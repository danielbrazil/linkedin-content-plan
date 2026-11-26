# Diagnosing a slow EF Core endpoint | Part 1/4

How do you diagnose a slow endpoint using Entity Framework Core (EF Core)?

Start with one request, not a random optimization.

Ana's order-history screen needs her three newest orders: dates, totals, and line counts.

Trace the request duration alongside database command counts and durations.

• Many similar commands? Inspect loading loops.
• One slow command? Inspect its actual plan and blocking.
• Most time outside database calls? Profile application work or other dependencies.

Do not assume the database is the bottleneck.

89\. What should I inspect about DbContext?

It coordinates a short unit of database work. A typical web request uses one scoped context, not a singleton kept forever.

Do not overlap operations on one context. Await them; independent parallel work needs separate contexts.

A context is not an always-open transaction. Its owner disposes it.

90\. Is this read unnecessarily tracking entities?

Tracking remembers entities for saving edits.
AsNoTracking returns detached entities; editing them alone does not save changes.
AsNoTrackingWithIdentityResolution shares one detached object per repeated key within that result.

For Ana's values-only list, Select can avoid entities entirely.

But adding AsNoTracking alone will NOT remove loading loops or unused columns.

91\. Where are the related-data calls happening?

• Eager loading: Include requests lines up front.
• Explicit loading: LoadAsync requests lines later.
• Configured lazy loading: accessing a property can trigger a query.

📝 Example:
Our baseline loads three orders, then calls LoadAsync for each order's lines.

Trace:
1 order query
3 separate line queries
= 4 commands for one list operation.

It also fetches internal notes the screen never uses.

That is evidence of unnecessary work, not yet proof of how much production latency it causes.

📌 Interview takeaway:
"I locate where request time goes, then inspect the calls and data behind that evidence."

➡️ Next: replace this loading loop and compare the same response before and after.

Examples and deeper explanations:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/Ef_Core_Slow_Endpoint.md

#EFCore #DotNet #Database
