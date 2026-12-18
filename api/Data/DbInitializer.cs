using BambooStore.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BambooStore.Api.Data;

public static class DbInitializer
{
    public static async Task InitializeAsync(AppDbContext db)
    {
        await db.Database.EnsureCreatedAsync();

        if (await db.Products.AnyAsync())
        {
            return;
        }

        db.Products.AddRange(
            new Product { Name = "Wireless Headphones", Category = "Electronics", Emoji = "🎧", Price = 2499m, Stock = 25, Description = "Over-ear Bluetooth headphones with 30-hour battery and active noise cancellation." },
            new Product { Name = "Smart Watch Pro", Category = "Electronics", Emoji = "⌚", Price = 4999m, Stock = 15, Description = "Fitness tracking, heart-rate monitor, GPS and a 7-day battery life." },
            new Product { Name = "Bluetooth Speaker", Category = "Electronics", Emoji = "🔊", Price = 1799m, Stock = 30, Description = "Waterproof portable speaker with deep bass and 12-hour playtime." },
            new Product { Name = "USB-C Fast Charger 65W", Category = "Electronics", Emoji = "🔌", Price = 1299m, Stock = 50, Description = "GaN charger that powers laptops, tablets and phones at the same time." },
            new Product { Name = "Cotton Casual Shirt", Category = "Fashion", Emoji = "👕", Price = 899m, Stock = 40, Description = "Breathable 100% cotton shirt for everyday comfort." },
            new Product { Name = "Running Shoes", Category = "Fashion", Emoji = "👟", Price = 2999m, Stock = 20, Description = "Lightweight mesh running shoes with cushioned soles." },
            new Product { Name = "Leather Wallet", Category = "Fashion", Emoji = "👛", Price = 699m, Stock = 35, Description = "Slim genuine leather wallet with six card slots." },
            new Product { Name = "Steel Water Bottle", Category = "Home & Kitchen", Emoji = "🍶", Price = 549m, Stock = 60, Description = "Double-walled insulated bottle that keeps drinks cold for 24 hours." },
            new Product { Name = "Non-stick Frying Pan", Category = "Home & Kitchen", Emoji = "🍳", Price = 1199m, Stock = 18, Description = "Even-heating 28 cm pan with a PFOA-free non-stick coating." },
            new Product { Name = "Bamboo Cutting Board", Category = "Home & Kitchen", Emoji = "🎋", Price = 399m, Stock = 40, Description = "Eco-friendly solid bamboo board that is gentle on knives." },
            new Product { Name = "Clean Code", Category = "Books", Emoji = "📘", Price = 599m, Stock = 22, Description = "A handbook of agile software craftsmanship by Robert C. Martin." },
            new Product { Name = "Yoga Mat", Category = "Sports", Emoji = "🧘", Price = 1099m, Stock = 27, Description = "Non-slip 6 mm mat with a carrying strap." },
            new Product { Name = "Cricket Bat", Category = "Sports", Emoji = "🏏", Price = 2199m, Stock = 12, Description = "Kashmir willow bat with a balanced pick-up for club-level play." });

        await db.SaveChangesAsync();
    }
}
