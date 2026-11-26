using Microsoft.EntityFrameworkCore;

namespace SlowOrderHistory;

public sealed class OrdersDb(DbContextOptions<OrdersDb> options) : DbContext(options)
{
    public DbSet<Customer> Customers => Set<Customer>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<OrderLine> Lines => Set<OrderLine>();
    public DbSet<OrderEvent> Events => Set<OrderEvent>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Order>().HasIndex(o => new { o.CustomerId, o.PlacedAt, o.Id });
        model.Entity<Order>().Property(o => o.Version).IsConcurrencyToken();
        model.Entity<Customer>().Property(c => c.Name).HasMaxLength(100);
        model.Entity<OrderLine>().ToTable(t => t.HasCheckConstraint(
            "CK_OrderLine_Quantity", "\"Quantity\" > 0"));
    }
}

public sealed class Customer
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public List<Order> Orders { get; set; } = [];
}

public sealed class Order
{
    public int Id { get; set; }
    public int CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public DateTime PlacedAt { get; set; }
    public string Status { get; set; } = "Pending";
    public string InternalNotes { get; set; } = "";
    public Guid Version { get; set; } = Guid.NewGuid();
    public List<OrderLine> Lines { get; set; } = [];
    public List<OrderEvent> Events { get; set; } = [];
}

public sealed class OrderLine
{
    public int Id { get; set; }
    public int OrderId { get; set; }
    public Order Order { get; set; } = null!;
    public int Quantity { get; set; }
    public int UnitPriceCents { get; set; }
}

public sealed class OrderEvent
{
    public int Id { get; set; }
    public int OrderId { get; set; }
    public Order Order { get; set; } = null!;
    public string Kind { get; set; } = "";
}
