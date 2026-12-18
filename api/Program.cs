using BambooStore.Api.Data;
using BambooStore.Api.Models;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(ResolveConnectionString(builder.Configuration)));

var app = builder.Build();

await InitializeDatabaseAsync(app.Services);

var api = app.MapGroup("/api");

api.MapGet("/health", () => TypedResults.Ok(new { status = "ok" }));

api.MapGet("/categories", async (AppDbContext db) =>
    TypedResults.Ok(await db.Products.Select(p => p.Category).Distinct().OrderBy(c => c).ToListAsync()));

api.MapGet("/products", async (AppDbContext db, string? search, string? category) =>
{
    var query = db.Products.AsNoTracking();

    if (!string.IsNullOrWhiteSpace(search))
    {
        var term = $"%{search.Trim()}%";
        query = query.Where(p => EF.Functions.ILike(p.Name, term) || EF.Functions.ILike(p.Description, term));
    }

    if (!string.IsNullOrWhiteSpace(category))
    {
        query = query.Where(p => p.Category == category);
    }

    return TypedResults.Ok(await query.OrderBy(p => p.Id).ToListAsync());
});

api.MapGet("/products/{id:int}", async Task<Results<Ok<Product>, NotFound>> (int id, AppDbContext db) =>
{
    var product = await db.Products.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id);
    if (product is null)
    {
        return TypedResults.NotFound();
    }
    return TypedResults.Ok(product);
});

api.MapPost("/orders", async Task<Results<Created<OrderDto>, BadRequest<string>, Conflict<string>>> (CreateOrderRequest request, AppDbContext db) =>
{
    if (ValidateOrder(request) is { } error)
    {
        return TypedResults.BadRequest(error);
    }

    // Merge duplicate lines so stock is checked against the total requested per product.
    var quantities = request.Items
        .GroupBy(i => i.ProductId)
        .ToDictionary(g => g.Key, g => g.Sum(i => i.Quantity));
    var productIds = quantities.Keys.ToList();

    var products = await db.Products.Where(p => productIds.Contains(p.Id)).ToDictionaryAsync(p => p.Id);
    if (products.Count != quantities.Count)
    {
        return TypedResults.BadRequest("One or more products are no longer available.");
    }

    foreach (var (productId, qty) in quantities)
    {
        var product = products[productId];
        if (product.Stock < qty)
        {
            return TypedResults.Conflict($"Only {product.Stock} unit(s) of {product.Name} left.");
        }
    }

    var order = new Order
    {
        CustomerName = request.CustomerName.Trim(),
        Email = request.Email.Trim(),
        Address = request.Address.Trim(),
        CreatedAt = DateTime.UtcNow,
        Status = "Placed"
    };

    foreach (var (productId, qty) in quantities)
    {
        var product = products[productId];
        product.Stock -= qty;
        order.Items.Add(new OrderItem
        {
            ProductId = product.Id,
            ProductName = product.Name,
            UnitPrice = product.Price,
            Quantity = qty
        });
    }
    order.Total = order.Items.Sum(i => i.UnitPrice * i.Quantity);

    db.Orders.Add(order);

    try
    {
        // Stock updates and the order are saved in one transaction.
        await db.SaveChangesAsync();
    }
    catch (DbUpdateConcurrencyException)
    {
        return TypedResults.Conflict("Stock changed while placing your order. Please review your cart and try again.");
    }

    return TypedResults.Created($"/api/orders/{order.Id}", OrderDto.From(order));
});

api.MapGet("/orders/{id:int}", async Task<Results<Ok<OrderDto>, NotFound>> (int id, AppDbContext db) =>
{
    var order = await db.Orders.AsNoTracking().Include(o => o.Items).FirstOrDefaultAsync(o => o.Id == id);
    if (order is null)
    {
        return TypedResults.NotFound();
    }
    return TypedResults.Ok(OrderDto.From(order));
});

app.Run();

static string ResolveConnectionString(IConfiguration configuration)
{
    // Supports DATABASE_URL=postgres://user:pass@host:port/db (as used in docker-compose.yml).
    var url = Environment.GetEnvironmentVariable("DATABASE_URL");
    if (string.IsNullOrWhiteSpace(url))
    {
        return configuration.GetConnectionString("Default")
               ?? throw new InvalidOperationException("No DATABASE_URL or ConnectionStrings:Default configured.");
    }

    var uri = new Uri(url);
    var userInfo = uri.UserInfo.Split(':', 2);
    var builder = new NpgsqlConnectionStringBuilder
    {
        Host = uri.Host,
        Port = uri.Port > 0 ? uri.Port : 5432,
        Database = uri.AbsolutePath.TrimStart('/'),
        Username = Uri.UnescapeDataString(userInfo[0]),
        Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty
    };
    return builder.ConnectionString;
}

static async Task InitializeDatabaseAsync(IServiceProvider services)
{
    // The database container may still be starting, so retry for a short while.
    for (var attempt = 1; ; attempt++)
    {
        try
        {
            using var scope = services.CreateScope();
            await DbInitializer.InitializeAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>());
            return;
        }
        catch (Exception ex) when (attempt < 15)
        {
            Console.WriteLine($"Database not ready (attempt {attempt}): {ex.Message}");
            await Task.Delay(TimeSpan.FromSeconds(2));
        }
    }
}

static string? ValidateOrder(CreateOrderRequest request)
{
    if (string.IsNullOrWhiteSpace(request.CustomerName) || request.CustomerName.Length > 100)
        return "Please enter a valid name (max 100 characters).";
    if (string.IsNullOrWhiteSpace(request.Email) || request.Email.Length > 200 || !request.Email.Contains('@'))
        return "Please enter a valid email address.";
    if (string.IsNullOrWhiteSpace(request.Address) || request.Address.Length > 300)
        return "Please enter a delivery address (max 300 characters).";
    if (request.Items is null || request.Items.Count == 0)
        return "Your cart is empty.";
    if (request.Items.Any(i => i.ProductId <= 0 || i.Quantity < 1 || i.Quantity > 20))
        return "Each item needs a valid product and a quantity between 1 and 20.";
    return null;
}
