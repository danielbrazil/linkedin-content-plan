# Diagnosing a slow EF Core endpoint | Part 2/4

We found unnecessary work in Ana's order-history query. Now fix THAT work, not every Entity Framework Core (EF Core) setting.

92\. What did the command trace reveal?

One query loads three orders. A loop then loads each order's lines separately.

1 + 3 = 4 database commands.

This is N+1: one parent query, then one extra query for each of N parents.

The order query also fetches unused internal notes.

93\. How do we remove that work?

Keep the customer filter, newest-first order, and three-row limit. Replace the loading loop with projection: Select only the response values.

📝 Example:
Select(o => new {
  o.Id,
  o.PlacedAt,
  TotalCents = o.Lines.Sum(
    l => l.Quantity * l.UnitPriceCents),
  LineCount = o.Lines.Count
})

The database calculates totals and counts. No line entities need to be downloaded first.

Our runnable before/after comparison verifies:
• Commands: 4 → 1.
• Internal notes selected: yes → no.
• Tracked entities: 9 → 0.
• Response values and ordering: unchanged.

The same orders, 106, 105, and 103, each return 2000 cents and 2 lines.

That proves less unnecessary work, NOT "four times faster." Measure real request latency separately.

94\. Why not just add Include or AsSplitQuery?

Include is useful if the screen needs the full related entity graph. This screen only needs totals and counts.

Including sibling collections can multiply rows:
3 lines × 2 events = 6 joined rows for one order.

AsSplitQuery can load orders, lines, and events separately: 3 commands in that example, avoiding the multiplication.

But it adds round trips and buffering; concurrent writes can change the view between statements. Use suitable isolation if a consistent view is required.

Those are trade-offs, not automatic fixes. Our chosen projection avoids loading those collections at all.

📌 Interview takeaway:
"I remove the work shown by the trace, then verify the exact same response."

➡️ Next: what to inspect if the remaining single query is still slow.

Examples and deeper explanations:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/Ef_Core_Slow_Endpoint.md

#EFCore #DotNet #Database
