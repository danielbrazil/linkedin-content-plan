# Diagnosing a slow EF Core endpoint

Ana opens her order history. The screen needs order dates, totals, and item counts. It does not need internal notes, every order ever placed, or a separate database request for each order.

**EF Core means Entity Framework Core**, the .NET library that maps application objects to database data. It can translate **LINQ (Language Integrated Query)** expressions into **SQL (Structured Query Language)**. Convenient code still needs a deliberate query shape.

**How do you diagnose a slow EF Core endpoint?** Trace one request, locate where its time goes, inspect the database commands and data returned, change the demonstrated source of unnecessary work, then compare the same response and representative timings again.

Here is a worked investigation, not just a list of EF Core features.

## Follow the four parts

1. [Find where the time goes](./Ef_Core_Slow_Endpoint_Part_1_of_4_Context_Tracking_And_Loading.md)
2. [Fix the work you found](./Ef_Core_Slow_Endpoint_Part_2_of_4_Query_Counts_Projection_And_Splits.md)
3. [If one query is still slow](./Ef_Core_Slow_Endpoint_Part_3_of_4_Translation_Pages_And_Migrations.md)
4. [Verify before release](./Ef_Core_Slow_Endpoint_Part_4_of_4_Transactions_Concurrency_And_Parameters.md)

## Our order-history scenario

Ana has five orders. Ben has one. Peter has none. Some orders share the same date and time, so ordering by date alone cannot uniquely identify a page boundary.

An order has:

- A customer ID, date, and status.
- Lines with quantity and purchase-time unit price.
- A collection of history events.
- Internal notes that the list screen must not fetch.
- A version token to detect stale updates.

The runnable example stores money as integer cents to keep the cross-provider teaching queries simple. A real application must also choose suitable currency, precision, bounds, and overflow rules.

The example is the **query handler behind an endpoint**, not a hosted web application. An actual endpoint must authenticate the caller, derive or authorize its customer scope, validate cursor input, map errors to responses, and pass request cancellation into the handler. A customer ID supplied by the browser is not authorization.

## Worked diagnosis: Ana's order-history request

### Step 1: define the symptom and the expected response

The reported symptom is "opening order history feels slow." That is the starting report, not a measured explanation.

For this investigation, the request needs **Ana's three newest orders**, each with its ID, timestamp, total, and line count. Keep the same customer filter, order, and page size throughout the comparison.

On a real endpoint, record a baseline for one correlated request:

- Total request duration.
- Number of database commands, their durations, and repeated command patterns.
- Returned rows and fields, plus the size of the response.
- Time spent outside database calls, such as object creation and response serialization, meaning converting objects into response data.

Use the application's request tracing and EF command logs together. The `Microsoft.EntityFrameworkCore.Database.Command` logging category exposes database command activity; keep sensitive parameter values out of production logs.

**First decision:**

| Evidence from the request | Investigate next |
|---|---|
| Many similar short commands | Relationship loading inside loops; N+1 queries. |
| One database command dominates | Its actual plan, reads or buffers, row estimates, indexes, and blocking. |
| Many rows or large unused fields | Filtering, page bounds, projection, and collection joins. |
| Request time is mostly outside database calls | Application work, allocations, serialization, or another dependency. |

Database command timings are not the whole request: object materialization and serialization can happen outside them. Do not assume EF is the bottleneck just because the endpoint uses it.

### Step 2: reproduce the unnecessary work

Here is the baseline query pattern:

```csharp
var orders = await db.Orders
    .Where(o => o.CustomerId == 1)
    .OrderByDescending(o => o.PlacedAt)
    .ThenByDescending(o => o.Id)
    .Take(3)
    .ToListAsync();

foreach (var order in orders)
    await db.Entry(order).Collection(o => o.Lines).LoadAsync();

var rows = orders.Select(o => new OrderSummary(
    o.Id, o.PlacedAt,
    o.Lines.Sum(l => l.Quantity * l.UnitPriceCents),
    o.Lines.Count)).ToList();
```

The parent orders are already in memory when the loop starts. Each `LoadAsync` issues another command to fetch that order's lines.

The runnable comparison reproduces this trace:

```text
1. Read the three newest orders for customer 1.
2. Read lines for order 106.
3. Read lines for order 105.
4. Read lines for order 103.
```

That is **four commands for one list operation**. The first command also selects `InternalNotes`, although the response does not use it. The context tracks three orders and six lines: nine entities that this read-only screen does not need to edit.

**Diagnosis at the query layer:** repeated relationship loads, unused columns, and unnecessary entity materialization/tracking. The loop is the demonstrated source of extra commands. Merely adding `AsNoTracking` would not remove that loop or the unused columns.

These are observed sources of avoidable work in the teaching example. Production tracing is still needed to establish how much each contributes to a real endpoint's latency.

### Step 3: fix this query, not every EF setting

Keep the filter, ordering, and three-row limit. Move the response shape into the database query:

```csharp
var rows = await db.Orders
    .Where(o => o.CustomerId == 1)
    .OrderByDescending(o => o.PlacedAt)
    .ThenByDescending(o => o.Id)
    .Take(3)
    .Select(o => new OrderSummary(
        o.Id,
        o.PlacedAt,
        o.Lines.Sum(l => l.Quantity * l.UnitPriceCents),
        o.Lines.Count))
    .ToListAsync();
```

Now the provider translates the total and count into database calculations. We do not load line entities or internal notes. The result contains values, not entities, so no change-tracking entries are created.

The [query implementation](./examples/SlowOrderHistory/OrderHistory.cs) deliberately keeps both versions:

- `ReadWithRepeatedLoadsAsync`: the baseline to diagnose.
- `ReadAsync`: the projected query.

They share the same filtering and pagination logic so the comparison does not accidentally change which orders are returned.

### Step 4: prove that the fix preserves the response

The checked three-row response is identical in both versions:

| Order ID | Timestamp (UTC, Coordinated Universal Time) | Total in cents | Line count |
|---|---|---|---|
| 106 | 2026-11-04 12:00 | 2000 | 2 |
| 105 | 2026-11-03 12:00 | 2000 | 2 |
| 103 | 2026-11-02 12:00 | 2000 | 2 |

The executable check compares the complete response records, including timestamps and ordering, then checks the work performed:

| Observation | Before | After |
|---|---|---|
| Database commands | 4 | 1 |
| Internal notes selected | Yes | No |
| Tracked entities | 9 | 0 |
| Response values and order | Same | Same |

This proves the removal of specific unnecessary work. **It does not prove that the endpoint is four times faster.** Network latency, database execution, object creation, and other request work still determine response time.

### Step 5: if it is still slow, follow the remaining evidence

Do not stop at "one command":

1. Inspect the actual command and plan on the real SQL Server or PostgreSQL database. `ToQueryString()` only shows translation.
2. Compare expected rows with actual rows, reads or buffers, and lock waits. Check the order-history access pattern before proposing an index such as `(CustomerId, PlacedAt, Id)`.
3. Check both the customer/date/ID access path and the order-line lookup used by the aggregate. One command can still do expensive work.
4. For deep pages, compare offset paging with a date-and-ID keyset cursor. Keep page size bounded.
5. If database work is no longer dominant, profile the application or dependency work identified by the request trace.

Repeat with representative data, parameter values, and load. Compare request latency distributions, not one lucky call. Release only after correctness checks pass and any needed index migration has been reviewed.

**Conclusion for this case:** we found and removed an N+1 loading pattern and excess data materialization while preserving the exact history response. We have not claimed a measured production latency improvement or blamed transactions and version tokens for this read-path problem.

## Interview explanations behind the diagnosis

Questions 089-097 explain the query and deployment decisions above. Questions 098-100 are correctness and security guardrails for related write operations; they are not additional causes found in this read-only request.

## 089. What responsibilities and lifetime constraints does DbContext have?

**Simple answer:** a `DbContext` coordinates one short unit of database work.

It knows the model, builds queries, tracks loaded entities when requested, and saves changes. It is not the database itself and does not keep a transaction open for its entire lifetime by default.

In a typical ASP.NET Core web application, `AddDbContext` registers it as scoped: normally one context per request scope. That is a useful default, not a requirement to use one context forever.

```csharp
await using var db = new OrdersDb(options);
var rows = await OrderHistory.ReadAsync(
    db, customerId: 1, after: null, pageSize: 2);
```

The caller owns and disposes this manually created context. A context resolved from dependency injection is normally disposed with its scope.

### Going deeper: one context is not a parallel worker pool

Do not start overlapping operations on the same context, even when both are asynchronous reads. Await the operation before using that context again.

If work genuinely needs independent parallel database operations, give each operation its own context, often through `IDbContextFactory<OrdersDb>`, and bound the concurrency. Separate contexts can also mean separate transaction boundaries.

Never capture a scoped context in a singleton service. A background worker should create its own scope or use a context factory. Long-lived tracking contexts accumulate state and may return previously tracked objects rather than a fresh application view.

**Interview answer:** "DbContext is a short-lived unit of work. I dispose it through its owner and never run concurrent operations on the same instance."

## 090. When should a query use tracking, AsNoTracking, or identity resolution?

**Simple answer:** tracking remembers entity instances and their state so you can edit them and call `SaveChangesAsync`.

- **Tracking:** load an order, change its status, save it. Repeated occurrences of the same key resolve to the same tracked object.
- **`AsNoTracking()`:** load read-only entities without attaching them to the context. Editing those objects alone does not make `SaveChangesAsync` persist their changes.
- **`AsNoTrackingWithIdentityResolution()`:** keep entities detached from the context, but share one object for each repeated key within the query result.

Imagine Ana appears as the customer of two orders. Identity resolution means those two references point to one Ana object, rather than two independent copies.

```csharp
var customers = await db.Orders
    .AsNoTrackingWithIdentityResolution()
    .Where(o => o.CustomerId == 1)
    .OrderBy(o => o.Id)
    .Select(o => o.Customer)
    .ToListAsync();
```

### Going deeper: projection can avoid entities entirely

For a list of scalar values, project only the fields needed by the screen. If the result contains no entity instances, there is nothing for the context to track.

An anonymous object containing an entity, such as `new { Order = o }`, is different: that entity can still be tracked.

No-tracking is not a universal speed guarantee. Identity resolution also has a cost and can save duplication in some result shapes. Measure the actual query.

**Interview answer:** "Track entities I intend to edit. Use no-tracking for read-only entities, identity resolution when repeated keys should share objects, and projection when I only need response fields."

## 091. How do eager, explicit, and lazy loading affect round trips and data volume?

**Simple answer:** they decide when related data is loaded.

**Eager loading:** request related rows as part of the planned query:

```csharp
var orders = await db.Orders
    .Include(o => o.Lines)
    .OrderBy(o => o.Id)
    .Take(3)
    .ToListAsync();
```

**Explicit loading:** request a relationship later, at a visible point in the code:

```csharp
await db.Entry(order).Collection(o => o.Lines).LoadAsync();
```

**Lazy loading:** accessing a navigation property may trigger a query automatically. It requires configuration, such as proxies or an injected loader; an ordinary navigation property does not enable it by itself.

In a loop, either explicit loading or configured lazy loading can issue a new request for every order.

### Going deeper: Include is not always one command

Eager loading with a single-query strategy can use joins. With `AsSplitQuery`, one logical operation uses multiple database commands. Loading several collections may also transfer much more data than the screen needs.

For totals and counts, projecting those calculated values is often clearer than loading all line objects.

**Interview answer:** "Eager loading plans relationships up front; explicit loading requests them deliberately later; lazy loading can hide database calls behind property access."

## 092. How do you detect and eliminate an N+1 query problem?

**Simple answer:** N+1 means one query loads a set of parents, then N extra queries load related data for those parents.

For three orders:

```csharp
var orders = await db.Orders.OrderBy(o => o.Id).Take(3).ToListAsync();
foreach (var order in orders)
    await db.Entry(order).Collection(o => o.Lines).LoadAsync();
```

That is one order query plus three line queries: **four database commands**. For 100 orders, the same pattern can become 101 commands.

Look at command logs or a command interceptor **for one application request**, not just the duration of a single query. Repeated nearly identical statements with changing order IDs are a clue.

Then choose a fix that preserves the required result:

- `Include` if the caller needs the entity graph.
- Projection if it only needs totals or selected fields.
- A bounded batch query if related data must be loaded separately.

The example verifies that the explicit-loading loop takes four reads and an eager-loading version retrieves the same lines in one read.

**Interview answer:** "I count database commands per request, identify repeated relationship queries, and replace the loop with a deliberate query shape."

## 093. How can projection reduce unnecessary columns and entity materialization?

**Simple answer:** `Select` tells the database which values the application actually needs.

**Materialization** means constructing .NET objects from returned rows. Avoiding unnecessary entities saves more than hiding fields after retrieval: it can reduce database output, network traffic, object creation, and change-tracker work.

```csharp
var rows = await db.Orders
    .Where(o => o.CustomerId == 1)
    .OrderByDescending(o => o.PlacedAt)
    .ThenByDescending(o => o.Id)
    .Take(2)
    .Select(o => new OrderSummary(
        o.Id,
        o.PlacedAt,
        o.Lines.Sum(l => l.Quantity * l.UnitPriceCents),
        o.Lines.Count))
    .ToListAsync();
```

`OrderSummary` is a **DTO (Data Transfer Object)**: a response-shaped value rather than the tracked order entity.

The total and line count are translated into database calculations. We do not first download every line and then add them in C#.

The example checks three measurable outcomes:

1. One database command.
2. No `InternalNotes` column in the command.
3. No entity entries in the context change tracker.

### Going deeper: fewer commands is not the entire diagnosis

One huge query can be worse than several small ones. Inspect the generated SQL, returned rows, database plan, logical reads or buffers, allocations, and representative request timings. Compare cold-start and warm-query behavior separately.

Do not publish "ten times faster" from a six-order in-memory dataset. This example proves query shape and correctness, not a production speedup.

**Interview answer:** "Project before materializing so the database sends the required fields and aggregates, rather than full entity graphs."

## 094. When should you choose a split query rather than a single query with multiple collection includes?

**Simple answer:** split queries can avoid multiplying rows when multiple sibling collections are joined.

Order 101 has **three lines and two events**. Joining both collections at the order level can produce **3 x 2 = 6 rows** for one order before EF assembles the object graph.

```csharp
var orders = await db.Orders
    .Where(o => o.Id == 101)
    .Include(o => o.Lines)
    .Include(o => o.Events)
    .AsSplitQuery()
    .ToListAsync();
```

In the checked example, a single query uses one command. The split version uses three: orders, lines, and events. Both reconstruct the same three lines and two events.

### Going deeper: splitting has a price

More commands can mean extra network round trips and buffering. Concurrent writes between statements can also produce a graph that never existed at one instant.

If the operation requires a consistent cross-statement snapshot, choose an appropriate transaction/isolation strategy for the target database and account for its costs.

Use split queries when measured duplication justifies the trade-off, not as a global cure. If the screen only needs line counts and totals, prefer the simpler projection instead.

**Interview answer:** "Split sibling collection loads when row multiplication is costly, while accounting for additional commands and cross-statement consistency."

## 095. How do LINQ-to-SQL translation limits differ from client-side evaluation?

**Simple answer:** a C# expression is not automatically something a database can execute.

EF Core's provider translates supported expressions. Unsupported logic inside a filter usually throws rather than silently downloading every row:

```csharp
var orders = await db.Orders
    .Where(o => ExampleFormatting.IsPacked(o.Status))
    .ToListAsync();
```

The custom method is ordinary application code. In our example the provider cannot translate the method call, even though its body contains a simple comparison.

Write the translatable comparison directly when it matches the intended semantics:

```csharp
var orders = await db.Orders
    .Where(o => o.Status == "Packed")
    .ToListAsync();
```

### Going deeper: the boundary matters

The final `Select` can contain client-side formatting after database filtering and limiting:

```csharp
var labels = await db.Orders
    .Where(o => o.CustomerId == 1)
    .OrderBy(o => o.Id)
    .Take(2)
    .Select(o => ExampleFormatting.Label(o.Id))
    .ToListAsync();
```

Calling `AsEnumerable` before a filter switches later operators to application-side processing. It does not make the database understand the method. Calling `ToList` also executes and buffers the preceding query.

Moving a filter after either boundary can transfer every candidate row. Explicit client evaluation is appropriate only when the amount of data and its semantics are deliberate.

Supported methods, null behavior, collation, and generated SQL can differ between SQL Server and PostgreSQL. Verify the provider, not just an in-memory LINQ expression.

**Interview answer:** "I keep filters and limits database-translatable. I use client-side processing intentionally after narrowing the data, not to hide a translation failure."

## 096. Why can keyset pagination outperform offset pagination, and what are its limitations?

**Simple answer:** offset says "skip this many rows"; keyset says "continue after these ordered values."

With descending date and ID ordering, continue after both values from the previous page:

```csharp
orders = orders.Where(o =>
    o.PlacedAt < after.PlacedAt ||
    (o.PlacedAt == after.PlacedAt && o.Id < after.Id));
```

Then apply the same order and a limit:

```csharp
orders.OrderByDescending(o => o.PlacedAt)
    .ThenByDescending(o => o.Id)
    .Take(pageSize);
```

Why both date and ID? If two orders have the same timestamp, the unique ID breaks the tie. A cursor containing only the date can skip one of them.

The example checks that two-row pages return Ana's IDs exactly once:

`106, 105, 103, 102, 101`

### Going deeper: a cursor is not a snapshot or a permission

A supporting index, such as `(CustomerId, PlacedAt, Id)`, can help the database locate the range instead of walking a deep offset. The actual plan still decides the access path.

Keyset pagination is natural for next/previous navigation, but not arbitrary "jump to page 500." Changing sort fields or filters changes the cursor's meaning. Mutable sort values and concurrent writes can still affect later pages.

Encode both ordered values with their precision intact, validate cursor input, and keep it bound to the same authorized customer and filter scope. A cursor does not grant access to data.

**Interview answer:** "Keyset uses the last ordered values to continue efficiently, with a unique tie-breaker and matching index. It does not provide arbitrary page jumps or a frozen dataset."

## 097. How should EF Core migrations be reviewed and deployed safely across environments?

**Simple answer:** a migration is a database-schema change, not just another application file.

Suppose the order-history query needs an index:

```csharp
model.Entity<Order>()
    .HasIndex(o => new { o.CustomerId, o.PlacedAt, o.Id });
```

Adding that model configuration does not update an existing production database. Generate and review a migration through the application's normal deployment process.

For a real migrations-enabled project, a review workflow can include:

```powershell
dotnet ef migrations script --idempotent --output migration-review.sql
```

This is a workflow illustration, **not a command supported by this teaching project**: the sample uses `EnsureCreatedAsync` only for its disposable SQLite database and contains no migrations or design-time tooling.

Review:

- Does a rename accidentally become a drop and recreate?
- Does a new required column need a staged backfill?
- Will an index build block important work or consume too much disk?
- Can the old and new application versions both run during deployment?
- What is the tested backup, recovery, or roll-forward plan?

### Going deeper: environments and providers are not interchangeable

Test upgrades against representative existing data, not only an empty database. A script marked idempotent checks migration history; it does not prove that the migration is safe or nonblocking.

SQL Server and PostgreSQL may need provider-specific migrations and SQL review. Prefer one controlled deployment actor with schema permissions; ordinary application requests should not need those permissions.

**Interview answer:** "I inspect generated schema changes and SQL, test real upgrade paths, and deploy with controlled permissions and a recovery plan."

## 098. How do EF Core transactions, SaveChanges, and retrying execution strategies interact?

**Simple answer:** one `SaveChangesAsync` normally applies its changes atomically when the database provider supports transactions and default transaction behavior is retained.

Two separate saves are not automatically one business transaction. If an order save succeeds but a later reservation fails, the first save may already be committed.

For several operations that must succeed together, use an explicit transaction:

```csharp
await using var transaction = await db.Database.BeginTransactionAsync();
// Make the first set of changes.
await db.SaveChangesAsync();
// Make the second set of changes.
await db.SaveChangesAsync();
await transaction.CommitAsync();
```

This is a transaction-boundary sketch. The executable checks add two customers through two saves, then explicitly roll back and verify that neither remains.

### Going deeper: retry the complete unit

A provider's retrying execution strategy may replay a query or a save after a recognized transient failure. It does not make a manually created multi-operation transaction safe by itself.

Use `db.Database.CreateExecutionStrategy().ExecuteAsync(...)` around the **whole transaction**, creating a fresh context and transaction inside each attempt.

If the connection drops during commit, success may be unknown. Stable operation identifiers, idempotency, and success verification may be needed before replaying a write. Do not retry payments or emails inside the database transaction without duplicate protection.

A version-token conflict is not automatically a transient connection problem. Handle the actual failure category and business decision.

**Interview answer:** "One save is normally atomic. Multiple saves need an explicit transaction when they form one unit, and retries must cover that complete unit safely."

## 099. How should optimistic concurrency be implemented using SQL Server rowversion or a suitable PostgreSQL concurrency token?

**Simple answer:** save only if the row still has the version you originally read.

Ana and Ben both load order 101 with version A. Ana saves a new status, changing the version to B. Ben's save still expects A, so it must not silently overwrite Ana.

Conceptually, the update includes both the row key and original version:

```sql
UPDATE Orders SET Status = @newStatus
WHERE Id = @id AND Version = @originalVersion;
```

If no expected row is updated, EF reports `DbUpdateConcurrencyException`. The row may have changed or been deleted. Choose a response: reload and ask the user, reject the stale edit, or merge intentionally using current data.

### Going deeper: choose the token for your provider

**SQL Server:** map a `byte[]` property using `IsRowVersion()`. SQL Server generates the new `rowversion`. Despite its name, it is not a date or time.

**PostgreSQL with Npgsql:** a `uint` property configured with `IsRowVersion()` can map to the system `xmin` value. Treat it as an opaque concurrency token, not a permanent business identifier or timestamp.

These are alternative provider-specific mappings, not configurations to apply together to the same property.

**Portable teaching example:** our `Guid Version` uses `IsConcurrencyToken()`. A GUID is a Globally Unique Identifier. The application must assign a new value for every relevant update:

```csharp
order.Status = "Packed";
order.Version = Guid.NewGuid();
await db.SaveChangesAsync();
```

Every writer must follow that rule, including bulk or raw-SQL updates if they use the same token protocol. A token initializer handles inserts only; it does not automatically regenerate on later edits.

For disconnected edits, preserve and check the version the caller originally saw. Reloading the newest version and ignoring the caller's old token defeats stale-edit detection.

The sample uses two contexts to prove that the second stale save fails and the first status remains. It does not exercise native `rowversion` or `xmin` behavior on database servers.

**Interview answer:** "I compare the original token during updates and deletes, use the provider's appropriate token mapping, and make conflict resolution a deliberate business action."

## 100. How do parameterized queries prevent SQL injection when using EF Core, raw SQL, or Dapper?

**Simple answer:** keep query instructions separate from input values.

In a LINQ query, a captured value such as `name` is normally bound as a parameter:

```csharp
var customers = await db.Customers
    .Where(c => c.Name == name)
    .ToListAsync();
```

For raw SQL in EF Core, pass an interpolated expression directly to a parameterizing API such as `FromSql`:

```csharp
var customers = await db.Customers
    .FromSql($"SELECT * FROM \"Customers\" WHERE \"Name\" = {name}")
    .ToListAsync();
```

The quoted identifiers match the sample's SQLite schema and PostgreSQL-style identifiers. SQL Server raw SQL needs its appropriate quoting/schema conventions.

Do **not** build a finished interpolated `string` and pass it to `FromSqlRaw`. Interpolation alone is not protection: the receiving API must create parameters.

### Going deeper: Dapper and dynamic identifiers

With Dapper, use a parameter object rather than concatenation:

```csharp
var customers = await connection.QueryAsync<Customer>(
    "SELECT Id, Name FROM Customers WHERE Name = @name",
    new { name });
```

This is a Dapper usage illustration, not part of the executable project; Dapper is not installed there.

Parameters represent **values**, not table names, column names, or sort direction. Map accepted sort choices to fixed expressions or allowlisted identifiers. Never concatenate an arbitrary column name from a request.

Parameterization does not replace authorization, input bounds, database permissions, or a good query plan. The sample checks both the returned rows and captured command parameters so its injection test is not just "the query happened to return nothing."

**Interview answer:** "I bind input as values through LINQ or parameter APIs, never concatenate it into SQL, and allowlist dynamic identifiers separately."

## Compare SQL Server and PostgreSQL

Run the sample with `--sql` to inspect both providers' translations of the **same** cursor query.

The checked SQL Server translation uses `TOP(@p)` and bracketed identifiers. The PostgreSQL translation uses `LIMIT @p` and quoted identifiers. Both keep:

- The customer filter.
- The date-and-ID cursor condition.
- Descending, deterministic order.
- A page-size limit.
- Database-side line totals and counts.
- No internal-notes column.

The actual output includes the complete generated statements. `ToQueryString()` is a debugging view, not evidence that a command executed or that the database chose a good plan.

For a real endpoint on either engine, capture actual command logs and representative parameter values securely, inspect the target engine's actual plan, and compare reads or buffers, returned rows, and request timings. SQL Server and PostgreSQL can choose different plans for the same LINQ.

## Run the example

Requires a .NET 10-capable SDK. From this repository in PowerShell:

```powershell
dotnet run --project '.\examples\SlowOrderHistory\SlowOrderHistory.csproj'
```

To print both providers' generated SQL as well:

```powershell
dotnet run --project '.\examples\SlowOrderHistory\SlowOrderHistory.csproj' -- --sql
```

- [Executable checks and seed data](./examples/SlowOrderHistory/Program.cs)
- [Reusable order-history query](./examples/SlowOrderHistory/OrderHistory.cs)
- [Model and context](./examples/SlowOrderHistory/OrdersDb.cs)
- [Command capture used by the checks](./examples/SlowOrderHistory/CommandCapture.cs)

**Verified:** 19 checks pass. Seventeen execute behavior against an isolated, in-memory SQLite database, including a direct before/after comparison of the same history response. Two translate the history query through the SQL Server and Npgsql PostgreSQL providers without opening connections.

The check runner throws on a failure; there is no success-shaped fallback. The SQLite database disappears when its connection is disposed. No installed SQL Server/PostgreSQL services or existing databases are changed.

**Scope:** this is not a performance benchmark or a hosted endpoint. It does not verify production query plans, live SQL Server/PostgreSQL execution, native database version tokens, migration deployment, transient-failure replay, or real authentication. Lazy loading and Dapper are explained, not enabled. The command recorder retains fake teaching values in memory only; do not copy sensitive parameter recording into production logging.

## Interview recap

| Question | Short answer |
|---|---|
| What responsibilities and lifetime constraints does DbContext have? | A short unit of work; dispose through its owner and avoid overlapping operations. |
| When should a query use tracking, AsNoTracking, or identity resolution? | Editing, detached reads, or detached reads with shared instances for repeated keys. |
| How do eager, explicit, and lazy loading affect round trips and data volume? | Load up front, deliberately later, or implicitly on configured property access. |
| How do you detect and eliminate an N+1 query problem? | Count commands per request; replace repeated loads with a planned query or bounded batch. |
| How can projection reduce unnecessary columns and entity materialization? | Select only response values and database aggregates before materializing. |
| When should you choose a split query rather than a single query with multiple collection includes? | When measured sibling-row multiplication justifies extra commands and consistency costs. |
| How do LINQ-to-SQL translation limits differ from client-side evaluation? | Keep supported filters in the database; cross to application-side work intentionally. |
| Why can keyset pagination outperform offset pagination, and what are its limitations? | Continue from indexed ordered values, with unique tie-breakers; no arbitrary page jump or frozen snapshot. |
| How should EF Core migrations be reviewed and deployed safely across environments? | Review SQL and upgrade impact, test existing data, and deploy with controlled permissions. |
| How do EF Core transactions, SaveChanges, and retrying execution strategies interact? | A save is normally atomic; multi-save retries need a complete replayable transaction boundary. |
| How should optimistic concurrency be implemented using SQL Server rowversion or a suitable PostgreSQL concurrency token? | Compare the original version, use provider-appropriate tokens, and resolve stale edits explicitly. |
| How do parameterized queries prevent SQL injection when using EF Core, raw SQL, or Dapper? | Separate values from instructions; allowlist identifiers rather than trying to parameterize them. |

## Official references

- [DbContext configuration, lifetime, and threading](https://learn.microsoft.com/en-us/ef/core/dbcontext-configuration/)
- [Tracking, no-tracking, and identity resolution](https://learn.microsoft.com/en-us/ef/core/querying/tracking)
- [Loading related data](https://learn.microsoft.com/en-us/ef/core/querying/related-data/)
- [Efficient querying, projection, and N+1](https://learn.microsoft.com/en-us/ef/core/performance/efficient-querying)
- [Single and split queries](https://learn.microsoft.com/en-us/ef/core/querying/single-split-queries)
- [Client and server evaluation](https://learn.microsoft.com/en-us/ef/core/querying/client-eval)
- [Pagination and unique ordering](https://learn.microsoft.com/en-us/ef/core/querying/pagination)
- [Applying and reviewing migrations](https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying)
- [Transactions](https://learn.microsoft.com/en-us/ef/core/saving/transactions)
- [Execution strategies and commit ambiguity](https://learn.microsoft.com/en-us/ef/core/miscellaneous/connection-resiliency)
- [Optimistic concurrency and rowversion](https://learn.microsoft.com/en-us/ef/core/saving/concurrency)
- [Npgsql concurrency tokens](https://www.npgsql.org/efcore/modeling/concurrency.html)
- [Parameterized raw SQL](https://learn.microsoft.com/en-us/ef/core/querying/sql-queries)
