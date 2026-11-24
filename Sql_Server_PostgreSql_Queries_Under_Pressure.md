# SQL Server and PostgreSQL: queries under pressure

A shop's order-history screen looks simple: show customers, their orders, and how much they spent.

Then a customer appears twice. Another disappears. A date filter becomes slow. Two checkouts compete for the last item.

These are different problems. First decide what the result should mean. Then choose a query shape, measure its work, and protect the data when requests overlap.

## Follow the four parts

1. [Joins, filters, and existence](./Sql_Server_PostgreSql_Part_1_of_4_Joins_Filters_And_Existence.md)
2. [Windows, query structure, and data design](./Sql_Server_PostgreSql_Part_2_of_4_Windows_Structure_And_Data_Design.md)
3. [Indexes and slow-query diagnosis](./Sql_Server_PostgreSql_Part_3_of_4_Indexes_And_Slow_Queries.md)
4. [Transactions, versions, and deadlocks](./Sql_Server_PostgreSql_Part_4_of_4_Transactions_Versions_And_Deadlocks.md)

## A small dataset

We have three customers:

| Customer ID | Name |
|---|---|
| 1 | Ana |
| 2 | Ben |
| 3 | Peter |

And four orders:

| Order ID | Customer ID | Date | Total | Status |
|---|---|---|---|---|
| 101 | 1 | 2026-11-01 | 40 | Paid |
| 102 | 1 | 2026-11-02 | 40 | Pending |
| 103 | 2 | 2026-11-03 | 20 | Paid |
| 104 | NULL | 2025-12-01 | 10 | Paid |

Order 104 represents a guest order, so its customer is intentionally unknown. Peter has no orders.

That gives us enough data to see duplicates, missing matches, ties, and NULL behavior without a large database.

## 076. How do inner joins, outer joins, and cross joins affect result sets?

**Simple answer:** a join decides which rows from two sources appear together.

- `INNER JOIN`: keep matching pairs. Ana appears twice because she has two orders; Ben appears once. Result: three rows.
- `LEFT JOIN`: keep every left-side customer, even without an order. Peter gets a row with NULL order columns. Result: four rows.
- `RIGHT JOIN`: the mirror of a left join; keep every right-side row.
- `FULL OUTER JOIN`: keep matches plus unmatched rows from both sides. Peter and the guest order are both retained. Result: five rows.
- `CROSS JOIN`: pair every customer with every order, whether related or not. Three times four gives twelve rows.

For PostgreSQL, using the supplied script's temporary tables:

```sql
SELECT c.customer_name, o.order_id
FROM customers AS c
LEFT JOIN orders AS o
    ON o.customer_id = c.customer_id
ORDER BY c.customer_id, o.order_id;
```

Result: Ana/101, Ana/102, Ben/103, Peter/NULL.

**Practical rule:** decide the intended result row first: one customer, one order, or one customer-order pair? Joining is not automatically one row per customer.

**Interview answer:** "Inner joins keep matches, outer joins preserve unmatched rows from the chosen side, and cross joins produce every pair."

## 077. When should filtering occur in WHERE rather than HAVING?

**Simple answer:** `WHERE` filters individual input rows. `HAVING` filters groups after aggregation.

To find customers whose 2026 orders total more than 60:

```sql
SELECT customer_id, SUM(total) AS spending
FROM orders
WHERE ordered_at >= TIMESTAMP '2026-01-01'
  AND ordered_at < TIMESTAMP '2027-01-01'
GROUP BY customer_id
HAVING SUM(total) > 60;
```

First keep the 2026 orders. Then add each customer's amounts. Finally keep groups above 60. Ana qualifies with 80.

Do not use `HAVING` as a general replacement for ordinary row filters. Express the intended filtering stage clearly; the optimizer still chooses the physical execution.

### Going deeper: a LEFT JOIN can lose customers

```sql
SELECT c.customer_name, o.order_id
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.customer_id
WHERE o.status = 'Paid';
```

Peter's NULL status does not satisfy `= 'Paid'`, so Peter disappears.

If the requirement is "all customers, with their paid orders when available," put that right-side condition in `ON` instead:

```sql
SELECT c.customer_name, o.order_id
FROM customers AS c
LEFT JOIN orders AS o
    ON o.customer_id = c.customer_id
   AND o.status = 'Paid';
```

Now Peter remains. Placement changes meaning, not just performance.

**Interview answer:** "WHERE filters rows before grouping; HAVING filters aggregated groups. With outer joins, filter placement also determines whether unmatched rows survive."

## 078. When should a query use EXISTS rather than IN or a join?

**Simple answer:** use `EXISTS` when asking whether at least one related row exists.

```sql
SELECT c.customer_name
FROM customers AS c
WHERE EXISTS (
    SELECT 1
    FROM orders AS o
    WHERE o.customer_id = c.customer_id
);
```

Ana and Ben appear once each. A join would produce two Ana rows unless you deliberately changed the query.

`IN` expresses membership in a set. For this positive membership test, `customer_id IN (SELECT customer_id FROM orders)` also finds Ana and Ben.

A join is appropriate when you need related order columns or one row per matching pair. Do not select `EXISTS` because someone claimed it is always faster: optimizers can produce similar plans.

### Going deeper: the NOT IN NULL trap

`NOT IN (1, 2, NULL)` does not prove that 3 is absent. Comparing against NULL leaves the result unknown, and `WHERE` keeps only true results.

Because our orders include a NULL customer ID, this returns no customers:

```sql
SELECT customer_name
FROM customers
WHERE customer_id NOT IN (SELECT customer_id FROM orders);
```

For "customers without orders," use a correlated `NOT EXISTS`. It correctly returns Peter:

```sql
SELECT c.customer_name
FROM customers AS c
WHERE NOT EXISTS (
    SELECT 1 FROM orders AS o
    WHERE o.customer_id = c.customer_id
);
```

**Interview answer:** "EXISTS asks whether a match exists without multiplying outer rows. IN expresses membership; a join returns pairs. Nullable NOT IN inputs need special care."

## 079. How do window functions differ from GROUP BY, and when would you use ROW_NUMBER or RANK?

**Simple answer:** grouping combines rows. A window function calculates across related rows while keeping each row.

`GROUP BY customer_id` puts rows with the same customer ID into a group. `SUM(total)` then adds the amounts in each group:

```sql
SELECT customer_id, SUM(total) AS spending
FROM orders
WHERE customer_id IS NOT NULL
GROUP BY customer_id
ORDER BY customer_id;
```

| Customer ID | Spending |
|---|---|
| 1 | 80 |
| 2 | 20 |

Ana's orders 101 and 102 have become one row with a total of 80. The result no longer contains one row per order. The filter excludes the guest order; Peter has no orders to group.

A windowed sum instead attaches that total to every order without combining the detail rows:

```sql
SELECT order_id, total,
    SUM(total) OVER (PARTITION BY customer_id) AS customer_total,
    ROW_NUMBER() OVER (ORDER BY total DESC, order_id) AS position,
    RANK() OVER (ORDER BY total DESC) AS spending_rank
FROM orders
ORDER BY total DESC, order_id;
```

The totals 40, 40, 20, 10 receive:

- `ROW_NUMBER`: 1, 2, 3, 4. Every row gets a unique position. Order ID breaks the price tie deterministically.
- `RANK`: 1, 1, 3, 4. Equal totals share a rank, and the next rank has a gap.

Use row numbering for one latest order per customer: partition by customer and order by date descending, then a unique order ID descending. Filter the computed number in an outer query or CTE.

Do not add the unique ID to the ranking expression if equal totals should share a rank. The outer `ORDER BY` controls presentation; a window's ordering alone does not guarantee output order.

**Interview answer:** "GROUP BY collapses groups; window functions preserve detail. ROW_NUMBER assigns unique positions; RANK preserves ties with gaps."

## 080. When should you choose a CTE, subquery, or temporary table?

**Simple answer:** choose the simplest form that makes the work clear.

- A **subquery** puts a query inside another query, such as a membership test or one derived result.
- A **CTE (Common Table Expression)** gives a name to a query expression using `WITH`, available to one statement. It helps explain multi-step logic and supports recursive queries.
- A **temporary table** stores an intermediate result. It can be reused across statements and indexed, but writing and maintaining it has a cost.

```sql
WITH customer_totals AS (
    SELECT customer_id, SUM(total) AS spending
    FROM orders
    GROUP BY customer_id
)
SELECT customer_id, spending
FROM customer_totals
WHERE spending > 60;
```

Think of the CTE as naming a step: "calculate totals." It is not a promise to calculate and store that step once.

### Going deeper: engine differences

SQL Server does not guarantee materialization of a CTE result. Its optimizer may choose physical operators such as spools, but a CTE is not a cached temporary table.

In PostgreSQL 18, a nonrecursive, side-effect-free SELECT CTE can be folded into its parent query. By default this happens with one reference; multiple references normally favor materialization. Eligible CTEs can use `MATERIALIZED` or `NOT MATERIALIZED` to influence that choice.

The supplied scripts explicitly store a CTE result in a temporary table. That storage comes from `SELECT INTO` in SQL Server or `CREATE TEMP TABLE ... AS` in PostgreSQL, not from `WITH` itself.

**Interview answer:** "Use subqueries and CTEs for clear statement structure; use temporary tables when explicit intermediate storage and reuse justify their cost. Check engine-specific plans."

## 081. How do normalization and deliberate denormalization affect consistency and performance?

**Simple answer:** normalization reduces duplicated facts and the risk that copies disagree.

Store a customer's current name in `Customers`, then reference the customer ID from orders. If the name changes, update one fact rather than hundreds of order rows.

Denormalization intentionally stores additional copies or derived results, such as a customer-spending summary for a busy dashboard. Reads may become simpler, but every relevant write now needs a reliable update strategy.

For a spending summary, decide:

1. Does it need to be correct immediately?
2. If so, which transaction updates both the order and summary?
3. If refreshed later, how stale may it be?
4. How will refunds, cancellations, failed jobs, and reconciliation work?

### Going deeper: history is not the same as accidental duplication

An order line should retain `unit_price_at_purchase`. A later catalog price change must not rewrite yesterday's receipt.

That purchase-time price is a distinct historical fact, not merely a cache of today's product price. The example verifies two units at 20 produce the historical line total of 40.

**Interview answer:** "Normalize to reduce update anomalies; denormalize a measured read bottleneck only with an explicit consistency and maintenance strategy."

## 082. How do SQL Server clustered and nonclustered indexes differ from PostgreSQL index and heap organization?

**Simple answer:** an index is a lookup structure, like a book's index. Its relationship with the table differs by database.

For SQL Server **rowstore**:

- A clustered index has table data at its leaf level, organized by the clustered key. A table can have one clustered index.
- A nonclustered index is separate. Its entries carry row locators: normally the clustered key, or a physical row identifier for a heap.
- Without a clustered index, the table is a heap. A primary key is not inherently required to be clustered.

For ordinary PostgreSQL tables:

- Table rows live in a heap.
- Indexes are separate structures pointing to heap tuples.
- A primary key creates a unique index; it does not turn the table into a SQL Server-style clustered table.

Neither storage layout guarantees query result ordering. Use `ORDER BY`.

### Going deeper: PostgreSQL CLUSTER is different

PostgreSQL `CLUSTER` rewrites a table according to an index once. Later writes do not maintain that ordering automatically. It also needs a strong table lock, so it is not a casual online tuning step.

**Interview answer:** "SQL Server's rowstore clustered index contains the table rows at its leaves. PostgreSQL normally keeps heap storage separate from indexes; CLUSTER is a one-time reorder."

## 083. How do composite-index column order, included columns, and filtered or partial indexes affect queries?

**Simple answer:** match index design to the query you actually run.

For a customer's orders within a date range, a useful candidate is:

```sql
CREATE INDEX ix_customer_date
ON orders (customer_id, ordered_at)
INCLUDE (total);
```

The B-tree key groups entries first by customer, then by date. This is a common fit for customer equality followed by a date range. It is not a universal best index for date-only searches.

`INCLUDE` makes `total` available as payload without making it part of the search key. SQL Server calls an index containing all required columns a covering index for that query.

A SQL Server **filtered index**, or PostgreSQL **partial index**, contains only rows matching a predicate:

```sql
CREATE INDEX ix_paid_date
ON orders (ordered_at)
INCLUDE (customer_id, total)
WHERE status = 'Paid';
```

This may be smaller than indexing all orders. The optimizer must be able to establish that the query fits the predicate; parameterization can make that harder.

### Going deeper: included columns are not free

Wider indexes require storage and extra write work. PostgreSQL can perform an index-only scan when the index supplies the needed values, but visibility-map information determines whether heap visibility checks can be skipped. `INCLUDE` does not guarantee zero heap fetches.

**Interview answer:** "Choose key order for access patterns, use INCLUDE for needed payload, and use filtered or partial indexes for an appropriate subset. Measure read savings against write cost."

## 084. How do execution plans, cardinality estimates, and statistics help diagnose slow queries?

**Simple answer:** a plan shows how the database intends to find and combine rows. An actual plan also reports what happened during execution.

**Cardinality** means row count. **Statistics** summarize data distributions, helping the optimizer estimate those counts.

Suppose a plan expects ten orders but actually reads a million. That bad estimate may lead to poor join choices, insufficient memory, or repeated expensive lookups.

Start with one specific slow query:

1. Capture its SQL and representative parameter values without exposing sensitive data.
2. Compare estimated rows with actual rows at the important operators.
3. Check logical reads or buffers, elapsed time, lookups, sorts, spills, and blocking.
4. Investigate skew, stale statistics, predicate expressions, and parameter-sensitive behavior.
5. Change one thing and repeat with realistic data.

For a SELECT in a safe PostgreSQL environment:

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, total FROM orders WHERE customer_id = 1;
```

In SQL Server, include the actual execution plan in SSMS and use `SET STATISTICS IO, TIME ON` around the SELECT.

**Warning:** PostgreSQL `EXPLAIN ANALYZE` executes the statement. Actual-plan collection in SQL Server also executes it. Use care with writes, expensive queries, triggers, and side effects.

A scan over our four-row table is reasonable. A tiny teaching dataset validates results and syntax, not production performance. Do not force index use to make a plan look impressive.

**Interview answer:** "Compare estimates with actual rows and measured work. Statistics inform estimates; the plan and workload tell me whether an index or query change helps."

## 085. What makes a predicate sargable, and how can functions or implicit conversions prevent efficient access?

**Simple answer:** sargable means "search-argument-able." A predicate is a filter condition, such as "order date falls in 2026." A sargable condition lets the database use a suitable index to locate the matching values directly.

Think of a diary sorted by date. You can jump to January 2026 and read until January 2027. That is different from opening every page and calculating which year its date belongs to.

With an ordinary B-tree index on the date column, a direct date range exposes useful boundaries. Extracting the year from the column generally does not provide that same search condition.

For PostgreSQL, prefer a half-open date range:

```sql
WHERE ordered_at >= TIMESTAMP '2026-01-01'
  AND ordered_at < TIMESTAMP '2027-01-01'
```

over wrapping the ordinary indexed column in `EXTRACT(YEAR FROM ordered_at) = 2026`.

In SQL Server, the equivalent comparison uses date-compatible values such as `'20260101'` and `'20270101'`, rather than `YEAR(OrderedAt) = 2026`.

The inclusive start and exclusive end include every time within the year without guessing the final fractional second.

### Going deeper: types and exceptions matter

Match parameter types to column types. A conversion applied to the indexed column can prevent efficient access, depending on the types and engine.

An expression index in PostgreSQL or an appropriately indexed computed column in SQL Server may support a deliberate expression. Some optimizers can also transform particular predicates. Therefore, "every function always prevents index use" is too broad.

Sargability enables an access path; it does not guarantee an index seek or a faster query. The optimizer may reasonably choose a scan.

**Interview answer:** "Keep searchable comparisons compatible with the index and data types, then inspect the plan. Sargable does not mean an index must be used."

## 086. How do ACID properties and isolation levels affect transaction correctness?

**Simple answer:** a transaction groups database work into one unit, such as saving an order and reserving stock.

- **Atomicity:** commit the unit or roll its changes back.
- **Consistency:** constraints and correct transaction logic preserve the rules, such as nonnegative stock. The database cannot infer missing business rules.
- **Isolation:** controls how overlapping transactions can observe or interfere with one another.
- **Durability:** a successful commit is preserved under the configured durability guarantees.

If a later operation fails, roll back the transaction rather than leaving half a checkout.

For one PostgreSQL stock row:

```sql
BEGIN;
UPDATE stock
SET quantity = quantity - 2
WHERE product_id = 1 AND quantity >= 2;
-- The caller must check that exactly one row changed.
ROLLBACK;
```

The example deliberately rolls back so it can verify the original quantity is restored. In a checkout, zero updated rows means no reservation: handle insufficient stock or a missing product explicitly.

This single conditional UPDATE avoids a separate, unprotected "read five, then write three" decision. Reserving several products or maintaining additional invariants needs a transaction designed for those rules.

### Going deeper: isolation is a correctness choice

Read Committed generally prevents dirty reads, but a later statement may see committed changes made by another transaction.

Repeatable Read preserves stronger repeat-read behavior, but details differ: SQL Server's lock-based Repeatable Read can still admit phantoms; PostgreSQL's snapshot-based Repeatable Read also prevents phantoms but can allow serialization anomalies.

Serializable aims to make committed results equivalent to some serial transaction order. It may add blocking or require transaction retries. Choose the level for the invariant, not because a label sounds fastest or safest.

**Interview answer:** "ACID defines transaction guarantees. I choose isolation based on the anomalies the business operation must prevent, and handle rollback or retries explicitly."

## 087. How do SQL Server locking and row-versioning options compare with PostgreSQL MVCC behavior?

**Simple answer:** locks coordinate access; row versions let readers see an appropriate committed view without always waiting for a writer.

Imagine one checkout changing a stock quantity from five to three while another request reads stock.

**SQL Server:**

- With locking Read Committed, the reader may wait on the writer's incompatible lock.
- With `READ_COMMITTED_SNAPSHOT` enabled, Read Committed reads generally use a statement-level committed snapshot instead.
- `SNAPSHOT` isolation, enabled separately, provides a transaction-level snapshot and can encounter update conflicts.

**PostgreSQL:**

- MVCC is the normal mechanism for ordinary reads.
- Read Committed uses a fresh snapshot for each statement.
- Repeatable Read uses a transaction snapshot established by its first non-transaction-control statement.
- Requested Read Uncommitted behaves as Read Committed.

### Going deeper: versions do not remove coordination

Writers can still conflict. Row locks, explicit locking reads, and schema locks still matter. Version retention and cleanup also have operational costs.

Two requests can both see "stock is five"; a snapshot alone is not a safe reservation protocol. Use conditional writes, appropriate locks or isolation, and retry handling for the complete invariant.

Never enable database-wide SQL Server options casually to "speed up reads." Assess semantics and operational impact with the database owner.

**Interview answer:** "SQL Server can use locking or configured row-versioned reads; PostgreSQL normally uses MVCC. Snapshot scope differs by isolation level, and neither engine eliminates writer conflicts."

## 088. How do you identify deadlocks and reduce them without weakening required consistency?

**Simple answer:** blocking is waiting; a deadlock is a cycle of transactions waiting for one another.

For example:

1. Checkout A locks product 1.
2. Checkout B locks product 2.
3. A needs product 2, so waits for B.
4. B needs product 1, so waits for A.

Neither can continue. The database chooses a victim so the other transaction can proceed.

For SQL Server, inspect a deadlock graph from Extended Events; the default `system_health` session normally captures these. The deadlock victim receives error 1205.

For PostgreSQL, inspect the server's deadlock report and the participating statements. The victim receives SQLSTATE `40P01`. `pg_stat_activity` and `pg_locks` help investigate live waits, but a resolved deadlock may already be gone from them.

Then reduce the cycle's causes:

- Access shared resources in a consistent order, such as product ID order.
- Keep transactions short; do not hold them open while waiting for user input or an external HTTP call.
- Investigate plans and indexes that cause unnecessarily broad access.
- Retry the **whole failed transaction**, from a fresh transaction, with bounded attempts and backoff.

Ordering helps but does not prove that every possible deadlock is eliminated; actual lock acquisition can involve more resources than the application expects.

### Going deeper: a safe retry must include side effects

If checkout already sent an email or charged a payment, replaying it blindly can duplicate that effect. Keep nontransactional effects outside the retry boundary or protect them with an outbox/idempotency design.

Do not hide correctness problems with `NOLOCK` or a weaker isolation level. SQL Server `NOLOCK` permits dirty reads and other inconsistent observations; it is not a general deadlock cure.

**Interview answer:** "I inspect the deadlock evidence, reduce inconsistent access ordering and transaction duration, then safely retry the entire victim transaction. I do not trade away required consistency."

## Run the examples

The two scripts create only session-local temporary tables. Run each in a fresh connection using a database and account you are authorized to use. No existing application tables are read or changed.

- [SQL Server script](./examples/SqlQueriesUnderPressure/sql-server.sql)
- [PostgreSQL script](./examples/SqlQueriesUnderPressure/postgresql.sql)

For a local SQL Server Express instance, from this repository in PowerShell:

```powershell
sqlcmd -S '.\SQLEXPRESS' -E -d tempdb -l 5 -t 30 -b `
    -i '.\examples\SqlQueriesUnderPressure\sql-server.sql'
```

`-E` uses your Windows identity. Adjust the instance and authentication for your authorized environment. The script explicitly sets the SQL Server session options required by its filtered index.

For an authorized local PostgreSQL connection:

```powershell
psql -X -h localhost -U your_user -d your_database `
    -v ON_ERROR_STOP=1 -f '.\examples\SqlQueriesUnderPressure\postgresql.sql'
```

Use your normal secure credential mechanism; do not put passwords in the script. `psql` must be on PATH or invoked by its installed absolute path.

Each script stops on failed assertions and reports ten passing check groups covering joins, outer-join filtering, grouped totals, existence/NULL behavior, window functions, CTE materialization into a temporary table, index syntax/date ranges, historical prices, rollback, and conditional stock updates.

**Verified:** SQL Server 2019 Express (15.0.2210.4) and PostgreSQL 18.4. SQL Server used only connection-local temporary tables; PostgreSQL ran in a separate disposable instance that was stopped afterward.

**Scope:** these are small, single-session correctness checks, not benchmarks. They do not reproduce concurrent overselling, deadlock victim selection, isolation anomalies, recovery/durability, or real production index choices. Those require separate, authorized multi-session or operational tests. PostgreSQL examples in the article use lowercase names; the SQL Server script uses `#` temporary tables and its own dialect equivalents.

## Interview recap

| Question | Short answer |
|---|---|
| How do inner joins, outer joins, and cross joins affect result sets? | Matching pairs, preserved unmatched rows, or every pair. |
| When should filtering occur in WHERE rather than HAVING? | WHERE filters rows; HAVING filters aggregated groups. |
| When should a query use EXISTS rather than IN or a join? | EXISTS asks about presence; IN expresses membership; joins return matching pairs. |
| How do window functions differ from GROUP BY, and when would you use ROW_NUMBER or RANK? | Windows keep detail; numbering gives positions, ranking preserves ties. |
| When should you choose a CTE, subquery, or temporary table? | Clarity for statement structure; explicit storage for reuse when justified. |
| How do normalization and deliberate denormalization affect consistency and performance? | Reduce duplicated facts; accept extra maintenance only for justified read benefits. |
| How do SQL Server clustered and nonclustered indexes differ from PostgreSQL index and heap organization? | SQL Server rowstore clustering contains table rows; PostgreSQL indexes normally remain separate from its heap. |
| How do composite-index column order, included columns, and filtered or partial indexes affect queries? | Keys guide searches; payload can cover values; predicates restrict indexed rows. |
| How do execution plans, cardinality estimates, and statistics help diagnose slow queries? | Compare expected rows with real rows and measured work. |
| What makes a predicate sargable, and how can functions or implicit conversions prevent efficient access? | Compatible search conditions enable useful index access; column expressions or conversions may obstruct it. |
| How do ACID properties and isolation levels affect transaction correctness? | Group work atomically and protect the operation's required invariants. |
| How do SQL Server locking and row-versioning options compare with PostgreSQL MVCC behavior? | Snapshot mechanisms and scope differ; coordination and writer conflicts remain. |
| How do you identify deadlocks and reduce them without weakening required consistency? | Inspect deadlock evidence, reduce cycles, and safely retry the whole transaction. |

## Official references

- [PostgreSQL: table expressions and joins](https://www.postgresql.org/docs/18/queries-table-expressions.html)
- [PostgreSQL: subquery expressions and NULL behavior](https://www.postgresql.org/docs/18/functions-subquery.html)
- [PostgreSQL: window functions](https://www.postgresql.org/docs/18/tutorial-window.html)
- [PostgreSQL: CTE folding and materialization](https://www.postgresql.org/docs/18/queries-with.html)
- [SQL Server: CTE usage guidelines](https://learn.microsoft.com/en-us/sql/t-sql/queries/with-common-table-expression-transact-sql?view=sql-server-ver17)
- [SQL Server: clustered and nonclustered indexes](https://learn.microsoft.com/en-us/sql/relational-databases/indexes/clustered-and-nonclustered-indexes-described?view=sql-server-ver17)
- [SQL Server: filtered indexes and required SET options](https://learn.microsoft.com/en-us/sql/relational-databases/indexes/create-filtered-indexes?view=sql-server-ver17)
- [PostgreSQL: multicolumn indexes](https://www.postgresql.org/docs/18/indexes-multicolumn.html)
- [PostgreSQL: index-only scans and included columns](https://www.postgresql.org/docs/18/indexes-index-only-scans.html)
- [PostgreSQL: partial indexes](https://www.postgresql.org/docs/18/indexes-partial.html)
- [PostgreSQL: CLUSTER](https://www.postgresql.org/docs/18/sql-cluster.html)
- [PostgreSQL: using EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html)
- [SQL Server: execution plans](https://learn.microsoft.com/en-us/sql/relational-databases/performance/execution-plans?view=sql-server-ver17)
- [SQL Server: locking and row versioning](https://learn.microsoft.com/en-us/sql/relational-databases/sql-server-transaction-locking-and-row-versioning-guide?view=sql-server-ver17)
- [PostgreSQL: transaction isolation](https://www.postgresql.org/docs/18/transaction-iso.html)
- [SQL Server: deadlock guide](https://learn.microsoft.com/en-us/sql/relational-databases/sql-server-deadlocks-guide?view=sql-server-ver17)
- [PostgreSQL: explicit locking and deadlocks](https://www.postgresql.org/docs/18/explicit-locking.html)
