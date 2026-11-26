# Diagnosing a slow EF Core endpoint | Part 3/4

Ana's history query now uses one command. What if the endpoint is STILL slow?

Entity Framework Core (EF Core) did not make database work disappear. Inspect the remaining query on the target engine.

Compare its actual plan, estimated versus actual rows, reads or buffers, and lock waits. Check the customer/date/ID access path AND the order-line lookup used for totals.

95\. Database translation or application-side work?

LINQ means Language Integrated Query; SQL means Structured Query Language.

The provider translates supported LINQ expressions to SQL. Verify filters and limits stayed in that query.

📝 Example:
Where(o => o.Status == "Packed")
can be translated.

Where(o => MyCustomCheck(o.Status))
usually cannot, unless that method has a configured translation.

An unsupported filter normally throws. EF does not silently download every order to run it.

The final Select can format results locally. AsEnumerable moves later work to the application; before a filter, it may transfer many unwanted rows.

96\. Offset or keyset pagination?

Offset: "Skip 10,000 rows, then take 20."
Keyset: "Continue after the last ordered values."

For newest orders first, order by date descending, THEN ID descending.

📝 Example:
The last row was date D, ID 102.
Next page:
date < D OR (date == D AND ID < 102)

Both values belong in the cursor. Date alone can skip orders sharing the same timestamp.

A matching index can help avoid a deep offset. Keyset is not a frozen snapshot or an arbitrary page jump. Preserve the filters and authorized customer scope.

97\. How should migrations reach production?

A migration changes the database schema.
Adding HasIndex to the model does not update an existing production database by itself.

If the plan justifies a new index, review its migration and SQL. Test existing data, index-build locks, backfills, old/new app compatibility, and recovery.

Use controlled deployment permissions, not schema changes during ordinary requests. SQL Server and PostgreSQL may need different migration SQL.

An idempotent script applies missing migrations; it does not guarantee safe or nonblocking changes.

📌 Interview takeaway:
"One command can still be expensive. I follow its plan and measured work, then deploy only the justified change."

➡️ Next: verify the fix and preserve correctness before release.

Examples and deeper explanations:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/Ef_Core_Slow_Endpoint.md

#EFCore #DotNet #Database
