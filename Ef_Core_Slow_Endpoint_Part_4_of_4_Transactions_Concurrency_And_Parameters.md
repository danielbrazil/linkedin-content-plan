# Diagnosing a slow EF Core endpoint | Part 4/4

How do we know our Entity Framework Core (EF Core) diagnosis helped?

The same three-order response now takes 1 command instead of 4, with no internal notes or tracked entities.

Next, measure representative request latency and verify customer isolation, tied-date pages, totals, and ordering. If time is mostly outside database calls, profile application work instead.

The checks below protect related writes and input handling. They are NOT causes we found in this read-only query.

98\. SaveChanges, transactions, and retries?

One SaveChangesAsync is normally atomic with a transaction-capable provider and default behavior. Two saves are not automatically one transaction.

📝 Example:
Save an order, then fail to reserve stock in a second save: the order may already be committed.

Use an explicit transaction when the operations must succeed together.

With a retrying execution strategy, wrap the WHOLE transaction in the strategy and create a fresh context per attempt.

A lost commit response can leave success unknown. Verify success or use stable operation IDs before replay. Protect payments and emails from duplicates.

99\. How do you stop a stale edit overwriting a newer one?

Optimistic concurrency compares the version you originally read with the stored version when saving.

📝 Example:
Ana and Ben read version A.
Ana saves → version B.
Ben saves expecting A → conflict, not a silent overwrite.

SQL Server: rowversion is a database-generated token, not a date/time.
PostgreSQL with Npgsql: a mapped xmin value can serve as the token.

Configure IsRowVersion() on byte[] for SQL Server or an appropriate uint property for Npgsql. Our portable example uses an application-managed token; every relevant writer must change it.

Handle DbUpdateConcurrencyException: reload, reject, or deliberately merge. Do not blindly replay stale edits.

100\. How do parameters prevent SQL injection?

SQL means Structured Query Language. Keep input values separate from query instructions.

• Ordinary LINQ (Language Integrated Query) comparisons bind captured values.
• EF FromSql with direct interpolation creates parameters.
• Dapper uses placeholders plus a parameter object.

📝 Example:
WHERE Name = @name
with a separately bound name value.

Do not concatenate input or pass a finished interpolated string to FromSqlRaw.

Parameters cannot stand for column names or sort direction. Map those choices to an allowlist.

Parameterization does not replace authorization.

📌 Interview takeaway:
"I verify unchanged results and representative performance, without weakening correctness or input safety."

Examples and deeper explanations:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/Ef_Core_Slow_Endpoint.md

#EFCore #DotNet #Database
