# SQL Server and PostgreSQL: queries under pressure | Part 3/4

"Add an index" is not a diagnosis. What does the query search for, and how much work does it do?

82\. Where do table rows and indexes live?

For SQL Server rowstore, a clustered index holds the table rows at its leaf level. A separate nonclustered index carries pointers to rows.

PostgreSQL normally stores rows in a heap: table storage separate from its indexes. A primary key does not create a SQL Server-style clustered table.

PostgreSQL CLUSTER reorders the table once, not automatically after later writes.

Neither engine guarantees output order without ORDER BY.

83\. How do index columns affect a query?

Think of an index like a book's index.

📝 Example:
For one customer's orders within a date range:
(customer_id, ordered_at) INCLUDE (total)

The key groups entries by customer, then date. INCLUDE stores an extra value without making it a search key.

A SQL Server filtered index or PostgreSQL partial index stores a subset, such as paid orders. The query must fit its condition.

Indexes add storage and write work. PostgreSQL may still visit the heap to check row visibility, even with INCLUDE.

84\. How do plans and statistics help?

Statistics summarize the data; the optimizer uses them to estimate row counts and choose a plan.

Expected 10 rows but processed a million? Compare estimates with actual rows, reads, sorts, lookups, and blocking.

A scan can be reasonable for a tiny table.

PostgreSQL EXPLAIN ANALYZE and SQL Server actual-plan collection execute the query. Use care with writes.

85\. What does sargable mean?

Sargable means "search-argument-able". In plain English: a filter lets the database use an index to locate matching values directly.

Think of a date-sorted diary: jump to January 2026, then read until January 2027, rather than calculate the year on every page.

📝 Example:
SQL Server, with an ordinary index on ordered_at:
Instead of: YEAR(ordered_at) = 2026
Prefer: ordered_at >= '20260101'
AND ordered_at < '20270101'

The range exposes the start and end dates to the index. It includes all of 2026, even values with a time.

Match parameter types too: converting the indexed column may obstruct access. Expression indexes or optimizer transformations can be exceptions.

Sargable enables index access; it does not guarantee index use or a faster query.

📌 Interview takeaway:
"I design indexes for real queries, compare estimates with actual work, and measure rather than guessing."

➡️ Next: protecting stock when two checkouts overlap.

Examples and deeper explanations:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/Sql_Server_PostgreSql_Queries_Under_Pressure.md

#SQL #SQLServer #PostgreSQL
