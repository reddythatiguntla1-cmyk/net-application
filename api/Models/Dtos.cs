namespace BambooStore.Api.Models;

public record OrderLineRequest(int ProductId, int Quantity);

public record CreateOrderRequest(string CustomerName, string Email, string Address, List<OrderLineRequest> Items);

public record OrderItemDto(int ProductId, string ProductName, decimal UnitPrice, int Quantity);

public record OrderDto(
    int Id,
    string CustomerName,
    string Email,
    string Address,
    DateTime CreatedAt,
    string Status,
    decimal Total,
    List<OrderItemDto> Items)
{
    public static OrderDto From(Order order) => new(
        order.Id,
        order.CustomerName,
        order.Email,
        order.Address,
        order.CreatedAt,
        order.Status,
        order.Total,
        order.Items.Select(i => new OrderItemDto(i.ProductId, i.ProductName, i.UnitPrice, i.Quantity)).ToList());
}
