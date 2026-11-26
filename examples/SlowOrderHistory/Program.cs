using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using SlowOrderHistory;

await using var connection = new SqliteConnection("Data Source=:memory:");
await connection.OpenAsync();
var capture = new CommandCapture();
var options = new DbContextOptionsBuilder<OrdersDb>()
    .UseSqlite(connection)
    .AddInterceptors(capture)
    .Options;

await using (var seed = NewDb())
{
    await seed.Database.EnsureCreatedAsync();
    seed.Customers.AddRange(
        new Customer { Id = 1, Name = "Ana" },
        new Customer { Id = 2, Name = "Ben" },
        new Customer { Id = 3, Name = "Peter" });
    for (int id = 101; id <= 106; id++)
    {
        var order = new Order
        {
            Id = id,
            CustomerId = id == 104 ? 2 : 1,
            PlacedAt = new DateTime(2026, 11, id switch
            {
                101 or 102 => 1,
                103 => 2,
                104 or 105 => 3,
                _ => 4
            }, 12, 0, 0, DateTimeKind.Utc),
            InternalNotes = new string('x', 2000),
            Lines = [
                new OrderLine { Quantity = 1, UnitPriceCents = 1000 },
                new OrderLine { Quantity = 2, UnitPriceCents = 500 }
            ],
            Events = [new OrderEvent { Kind = "Created" }]
        };
        if (id == 101)
        {
            order.Lines.Add(new OrderLine { Quantity = 1, UnitPriceCents = 300 });
            order.Events.Add(new OrderEvent { Kind = "Packed" });
        }
        seed.Orders.Add(order);
    }
    await seed.SaveChangesAsync();
}

int passed = 0;
await Check("Tracking reuses an entity and saves its changes", async () =>
{
    await using var db = NewDb();
    var first = await db.Customers.SingleAsync(c => c.Id == 3);
    var second = await db.Customers.SingleAsync(c => c.Id == 3);
    Require(ReferenceEquals(first, second), "Tracking did not resolve identity.");
    first.Name = "Peter Updated";
    await db.SaveChangesAsync();
    await using var verify = NewDb();
    Require(await verify.Customers.AnyAsync(c => c.Id == 3 && c.Name == "Peter Updated"),
        "Tracked change was not saved.");
});
await Check("No-tracking edits are not saved implicitly", async () =>
{
    await using var db = NewDb();
    var customer = await db.Customers.AsNoTracking().SingleAsync(c => c.Id == 3);
    customer.Name = "Not saved";
    Require(!db.ChangeTracker.Entries().Any(), "Read-only entity was tracked.");
    Require(await db.SaveChangesAsync() == 0, "Detached change was saved.");
});
await Check("Identity resolution shares repeated keys without context tracking", async () =>
{
    await using var db = NewDb();
    var plain = await db.Orders.AsNoTracking().Where(o => o.CustomerId == 1)
        .OrderBy(o => o.Id).Select(o => o.Customer).ToListAsync();
    Require(!ReferenceEquals(plain[0], plain[1]), "Plain no-tracking unexpectedly shared instances.");
    var resolved = await db.Orders.AsNoTrackingWithIdentityResolution()
        .Where(o => o.CustomerId == 1).OrderBy(o => o.Id).Select(o => o.Customer).ToListAsync();
    Require(ReferenceEquals(resolved[0], resolved[1]), "Identity resolution did not share instances.");
    Require(!db.ChangeTracker.Entries().Any(), "Identity resolution attached entities to the context.");
});
await Check("Explicit loading in a loop demonstrates N+1: four reads", async () =>
{
    await using var db = NewDb();
    var orders = await db.Orders.OrderBy(o => o.Id).Take(3).ToListAsync();
    foreach (var order in orders)
        await db.Entry(order).Collection(o => o.Lines).LoadAsync();
    Require(capture.Reads.Count == 4 && orders.Sum(o => o.Lines.Count) == 7,
        "Expected one parent read plus three line reads.");
    Console.WriteLine("  N+1 example: 1 order query + 3 line queries = 4 commands");
});
await Check("Eager loading gets the same graph with one read", async () =>
{
    await using var db = NewDb();
    var orders = await db.Orders.Include(o => o.Lines)
        .OrderBy(o => o.Id).Take(3).ToListAsync();
    Require(capture.Reads.Count == 1 && orders.Sum(o => o.Lines.Count) == 7,
        "Eager loading changed the graph or command count.");
});
await Check("Projection returns totals without notes, entities, or per-row reads", async () =>
{
    await using var db = NewDb();
    var rows = await OrderHistory.ReadAsync(db, 1, null, 50);
    Require(rows.Select(o => o.Id).SequenceEqual([106, 105, 103, 102, 101]),
        "Customer filter or stable ordering differs.");
    Require(rows.Single(o => o.Id == 101) is { TotalCents: 2300, LineCount: 3 },
        "Projected total or line count differs.");
    Require(capture.Reads.Count == 1 &&
        !capture.Reads[0].Sql.Contains("InternalNotes", StringComparison.Ordinal) &&
        !db.ChangeTracker.Entries().Any(), "Projection loaded unnecessary data or entities.");
    Console.WriteLine("  Projected history: 1 command, no InternalNotes, no tracked entities");
});
await Check("Diagnosis: the same history response uses four reads before and one after", async () =>
{
    List<OrderSummary> before;
    await using (var baseline = NewDb())
    {
        before = await OrderHistory.ReadWithRepeatedLoadsAsync(baseline, 1, null, 3);
        Require(capture.Reads.Count == 4 &&
            capture.Reads[0].Sql.Contains("InternalNotes", StringComparison.Ordinal) &&
            baseline.ChangeTracker.Entries().Count() == 9,
            "Baseline did not reproduce repeated loads and unnecessary entities.");
    }

    capture.Reads.Clear();
    await using var improved = NewDb();
    var after = await OrderHistory.ReadAsync(improved, 1, null, 3);
    Require(before.SequenceEqual(after) &&
        after.Select(o => o.Id).SequenceEqual([106, 105, 103]) &&
        after.All(o => o.TotalCents == 2000 && o.LineCount == 2),
        "Optimization changed the response values or order.");
    Require(capture.Reads.Count == 1 &&
        !capture.Reads[0].Sql.Contains("InternalNotes", StringComparison.Ordinal) &&
        !improved.ChangeTracker.Entries().Any(),
        "Improved query retained the diagnosed unnecessary work.");
    Console.WriteLine("  BEFORE: 4 commands; notes selected; 9 tracked entities");
    Console.WriteLine("  AFTER:  1 command; no notes; 0 tracked entities");
    Console.WriteLine("  SAME RESPONSE: IDs 106, 105, 103; each total 2000 cents, 2 lines");
});
await Check("Single versus split queries retain both sibling collections", async () =>
{
    await using var db = NewDb();
    var single = await db.Orders.AsNoTracking().Where(o => o.Id == 101)
        .Include(o => o.Lines).Include(o => o.Events).AsSingleQuery().ToListAsync();
    Require(capture.Reads.Count == 1 && single[0].Lines.Count == 3 && single[0].Events.Count == 2,
        "Single query result differs.");
    capture.Reads.Clear();
    var split = await db.Orders.AsNoTracking().Where(o => o.Id == 101)
        .Include(o => o.Lines).Include(o => o.Events).AsSplitQuery().ToListAsync();
    Require(capture.Reads.Count == 3 && split[0].Lines.Count == 3 && split[0].Events.Count == 2,
        "Split query result or count differs.");
    Console.WriteLine("  Same graph: single = 1 command; split = 3 commands (not a speed benchmark)");
});
await Check("An untranslatable filter fails rather than downloading all rows", async () =>
{
    await using var db = NewDb();
    bool rejected = false;
    try
    {
        _ = await db.Orders.Where(o => ExampleFormatting.IsPacked(o.Status)).ToListAsync();
    }
    catch (InvalidOperationException ex) when (ex.Message.Contains("could not be translated", StringComparison.Ordinal))
    {
        rejected = true;
    }
    Require(rejected && capture.Reads.Count == 0, "Unsupported server filter was not rejected.");
});
await Check("A final projection can format a database-filtered bounded result locally", async () =>
{
    await using var db = NewDb();
    var labels = await db.Orders.Where(o => o.CustomerId == 1)
        .OrderBy(o => o.Id).Take(2).Select(o => ExampleFormatting.Label(o.Id)).ToListAsync();
    Require(labels.SequenceEqual(["Order #101", "Order #102"]) && capture.Reads.Count == 1,
        "Final client formatting changed the bounded result.");
});
await Check("Keyset pages handle tied dates without duplicates or missing orders", async () =>
{
    await using var db = NewDb();
    List<int> ids = [];
    OrderCursor? cursor = null;
    while (true)
    {
        var page = await OrderHistory.ReadAsync(db, 1, cursor, 2);
        if (page.Count == 0)
            break;
        ids.AddRange(page.Select(o => o.Id));
        cursor = new OrderCursor(page[^1].PlacedAt, page[^1].Id);
    }
    Require(ids.SequenceEqual([106, 105, 103, 102, 101]), "Cursor skipped or repeated a tied row.");
    var empty = await OrderHistory.ReadAsync(db, 3, null, 2);
    Require(empty.Count == 0, "Customer without orders received rows.");
});
await Check("Page-size bounds reject unbounded or invalid requests", async () =>
{
    await using var db = NewDb();
    foreach (int size in new[] { 0, 51 })
    {
        bool rejected = false;
        try { _ = OrderHistory.Query(db, 1, null, size); }
        catch (ArgumentOutOfRangeException) { rejected = true; }
        Require(rejected, "Invalid page size was accepted.");
    }
});
await Check("One SaveChanges rolls back earlier inserts when a later row violates a constraint", async () =>
{
    await using var db = NewDb();
    int before = await db.Lines.CountAsync();
    db.Lines.AddRange(
        new OrderLine { OrderId = 101, Quantity = 1, UnitPriceCents = 1 },
        new OrderLine { OrderId = 101, Quantity = 0, UnitPriceCents = 1 });
    bool rejected = false;
    try { await db.SaveChangesAsync(); }
    catch (DbUpdateException ex) when (ex.InnerException is SqliteException { SqliteErrorCode: 19 })
    {
        rejected = true;
    }
    await using var verify = NewDb();
    Require(rejected && await verify.Lines.CountAsync() == before, "Failed save left a partial insert.");
});
await Check("An explicit rollback covers two successful SaveChanges calls", async () =>
{
    await using var db = NewDb();
    int before = await db.Customers.CountAsync();
    await using (var transaction = await db.Database.BeginTransactionAsync())
    {
        db.Customers.Add(new Customer { Name = "Rollback A" });
        await db.SaveChangesAsync();
        db.Customers.Add(new Customer { Name = "Rollback B" });
        await db.SaveChangesAsync();
        await transaction.RollbackAsync();
    }
    await using var verify = NewDb();
    Require(await verify.Customers.CountAsync() == before, "Rollback left one of the saves committed.");
});
await Check("A stale concurrency token rejects a lost update", async () =>
{
    await using var first = NewDb();
    await using var second = NewDb();
    var a = await first.Orders.SingleAsync(o => o.Id == 101);
    var b = await second.Orders.SingleAsync(o => o.Id == 101);
    a.Status = "Packed";
    a.Version = Guid.NewGuid();
    await first.SaveChangesAsync();
    b.Status = "Cancelled";
    b.Version = Guid.NewGuid();
    bool rejected = false;
    try { await second.SaveChangesAsync(); }
    catch (DbUpdateConcurrencyException) { rejected = true; }
    await using var verify = NewDb();
    Require(rejected && await verify.Orders.AnyAsync(o => o.Id == 101 && o.Status == "Packed"),
        "Stale edit overwrote the first writer.");
});
await Check("Interpolated raw SQL parameterizes hostile text as a value", async () =>
{
    await using var db = NewDb();
    string name = "Ana' OR 1=1 --";
    var customers = await db.Customers
        .FromSql($"SELECT * FROM \"Customers\" WHERE \"Name\" = {name}").ToListAsync();
    var command = capture.Reads.Single();
    Require(customers.Count == 0 && !command.Sql.Contains(name, StringComparison.Ordinal) &&
        command.ParameterValues.Contains(name), "Input was not kept separate from SQL text.");
});
await Check("LINQ also binds hostile text as a parameter", async () =>
{
    await using var db = NewDb();
    string name = "Ana' OR 1=1 --";
    var customers = await db.Customers.Where(c => c.Name == name).ToListAsync();
    var command = capture.Reads.Single();
    Require(customers.Count == 0 && !command.Sql.Contains(name, StringComparison.Ordinal) &&
        command.ParameterValues.Contains(name), "LINQ input changed the query meaning.");
});

var last = new OrderCursor(new DateTime(2026, 11, 3, 12, 0, 0, DateTimeKind.Utc), 105);
foreach (string provider in new[] { "SQL Server", "PostgreSQL" })
{
    await Check($"{provider} translates the same projected cursor query without a server connection", () =>
    {
        var builder = new DbContextOptionsBuilder<OrdersDb>();
        if (provider == "SQL Server")
            builder.UseSqlServer("Server=localhost;Database=TranslationOnly;Integrated Security=true;TrustServerCertificate=true");
        else
            builder.UseNpgsql("Host=localhost;Database=TranslationOnly;Username=unused");
        using var db = new OrdersDb(builder.Options);
        var query = OrderHistory.Query(db, 1, last, 2);
        string sql = query.ToQueryString();
        Require(sql.Contains("WHERE", StringComparison.Ordinal) &&
            sql.Contains("ORDER BY", StringComparison.Ordinal) &&
            sql.Contains("SUM", StringComparison.OrdinalIgnoreCase) &&
            !sql.Contains("InternalNotes", StringComparison.Ordinal) &&
            sql.Contains(provider == "SQL Server" ? "TOP(" : "LIMIT", StringComparison.Ordinal),
            "Provider SQL lost its filter, projection, ordering, or bound.");
        if (args.Contains("--sql", StringComparer.Ordinal))
            Console.WriteLine($"\n--- {provider}: translation only, not executed ---\n{sql}\n");
        return Task.CompletedTask;
    });
}

Console.WriteLine($"\nAll {passed} checks passed.");
Console.WriteLine("Execution: SQLite in memory. SQL Server/PostgreSQL: translation only, no connections.");

OrdersDb NewDb() => new(options);
static void Require(bool condition, string message)
{
    if (!condition)
        throw new InvalidOperationException(message);
}
async Task Check(string name, Func<Task> action)
{
    capture.Reads.Clear();
    await action();
    passed++;
    Console.WriteLine($"PASS: {name}");
}

public static class ExampleFormatting
{
    public static bool IsPacked(string status) => status == "Packed";
    public static string Label(int id) => $"Order #{id}";
}
