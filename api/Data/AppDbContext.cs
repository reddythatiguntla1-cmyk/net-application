using BambooStore.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BambooStore.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Product> Products => Set<Product>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Product>(e =>
        {
            e.Property(p => p.Name).HasMaxLength(200);
            e.Property(p => p.Category).HasMaxLength(100);
            e.Property(p => p.Emoji).HasMaxLength(16);
            e.Property(p => p.Price).HasPrecision(18, 2);
            e.HasIndex(p => p.Category);
            // PostgreSQL row version used to detect concurrent stock changes.
            e.Property<uint>("xmin")
                .HasColumnType("xid")
                .ValueGeneratedOnAddOrUpdate()
                .IsConcurrencyToken();
        });

        modelBuilder.Entity<Order>(e =>
        {
            e.Property(o => o.CustomerName).HasMaxLength(100);
            e.Property(o => o.Email).HasMaxLength(200);
            e.Property(o => o.Address).HasMaxLength(300);
            e.Property(o => o.Status).HasMaxLength(30);
            e.Property(o => o.Total).HasPrecision(18, 2);
            e.Property(o => o.CreatedAt).HasColumnType("timestamp with time zone");
            e.HasMany(o => o.Items)
                .WithOne(i => i.Order)
                .HasForeignKey(i => i.OrderId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<OrderItem>(e =>
        {
            e.Property(i => i.ProductName).HasMaxLength(200);
            e.Property(i => i.UnitPrice).HasPrecision(18, 2);
        });
    }
}
