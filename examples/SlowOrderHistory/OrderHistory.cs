using Microsoft.EntityFrameworkCore;

namespace SlowOrderHistory;

public sealed record OrderCursor(DateTime PlacedAt, int Id);
public sealed record OrderSummary(int Id, DateTime PlacedAt, int TotalCents, int LineCount);

public static class OrderHistory
{
    public static IQueryable<OrderSummary> Query(
        OrdersDb db, int customerId, OrderCursor? after, int pageSize)
        => Page(db, customerId, after, pageSize)
            .Select(o => new OrderSummary(
                o.Id,
                o.PlacedAt,
                o.Lines.Sum(l => l.Quantity * l.UnitPriceCents),
                o.Lines.Count));

    public static async Task<List<OrderSummary>> ReadWithRepeatedLoadsAsync(
        OrdersDb db, int customerId, OrderCursor? after, int pageSize,
        CancellationToken cancellationToken = default)
    {
        var orders = await Page(db, customerId, after, pageSize).ToListAsync(cancellationToken);
        foreach (var order in orders)
            await db.Entry(order).Collection(o => o.Lines).LoadAsync(cancellationToken);

        return orders.Select(o => new OrderSummary(
            o.Id, o.PlacedAt,
            o.Lines.Sum(l => l.Quantity * l.UnitPriceCents),
            o.Lines.Count)).ToList();
    }

    private static IQueryable<Order> Page(
        OrdersDb db, int customerId, OrderCursor? after, int pageSize)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(customerId, 1);
        ArgumentOutOfRangeException.ThrowIfLessThan(pageSize, 1);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(pageSize, 50);

        IQueryable<Order> orders = db.Orders.Where(o => o.CustomerId == customerId);
        if (after is not null)
        {
            orders = orders.Where(o =>
                o.PlacedAt < after.PlacedAt ||
                (o.PlacedAt == after.PlacedAt && o.Id < after.Id));
        }

        return orders
            .OrderByDescending(o => o.PlacedAt)
            .ThenByDescending(o => o.Id)
            .Take(pageSize);
    }

    public static Task<List<OrderSummary>> ReadAsync(
        OrdersDb db, int customerId, OrderCursor? after, int pageSize,
        CancellationToken cancellationToken = default) =>
        Query(db, customerId, after, pageSize).ToListAsync(cancellationToken);
}
