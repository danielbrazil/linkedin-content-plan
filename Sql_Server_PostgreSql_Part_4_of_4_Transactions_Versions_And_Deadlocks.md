# SQL Server and PostgreSQL: queries under pressure | Part 4/4

Stock is five. Two checkouts each read five. Can both safely reserve four?

Not with an unprotected "read, decide, then write" sequence.

86\. What do ACID and isolation protect?

A transaction groups work, such as saving an order and reserving stock.

• Atomicity: commit the unit or roll it back.
• Consistency: constraints and correct logic preserve business rules.
• Isolation: controls how overlapping transactions interact.
• Durability: a successful commit persists under the configured guarantees.

📝 Example:
UPDATE stock
SET quantity = quantity - 4
WHERE product_id = 1 AND quantity >= 4;

Check the affected row count. One row means reserved; zero means no reservation. Do not silently continue checkout.

Group this with the order write in a suitable transaction.

Read Committed prevents reading uncommitted changes.
Repeatable Read protects rereads; engine guarantees differ.
Serializable targets results as if transactions ran one at a time, but may block or require retries. Choose for the business rule.

87\. Locks or row versions?

A lock coordinates competing operations.
A row version lets a reader see an appropriate earlier committed value.

SQL Server's locking Read Committed may make a reader wait for a writer. With READ_COMMITTED_SNAPSHOT enabled, Read Committed generally uses a statement snapshot instead.

Its separately enabled SNAPSHOT isolation provides a transaction-level snapshot and can encounter update conflicts.

PostgreSQL normally uses MVCC: Read Committed gets a fresh snapshot per statement; Repeatable Read uses a transaction snapshot.

Versions do not remove writer conflicts or all locks. Seeing an earlier quantity is not the same as reserving it.

88\. What is a deadlock?

Blocking: A waits for B.
Deadlock: A waits for B AND B waits for A.

📝 Example:
A locks product 1, then needs product 2.
B locks product 2, then needs product 1.

The database aborts a victim to break the cycle.

Inspect SQL Server deadlock graphs (error 1205) or PostgreSQL server deadlock reports (SQLSTATE 40P01).

Use consistent resource ordering and short transactions. Investigate unnecessarily broad database access.

Retry the whole failed transaction from the start, with bounded attempts and backoff, only when replaying it is safe. External payments or emails need duplicate protection.

Do not use weaker isolation or NOLOCK as a general deadlock cure.

📌 Interview takeaway:
"I protect the business rule, understand the snapshot boundary, and treat safe transaction retries as part of the design."

Examples and deeper explanations:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/Sql_Server_PostgreSql_Queries_Under_Pressure.md

#SQL #SQLServer #PostgreSQL
