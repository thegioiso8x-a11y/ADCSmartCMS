using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace AdcSmartCms.Tests;

public sealed class RegisterEndpointTests
{
    [Fact]
    public async Task Register_IsDisabled_ReturnsNotFound_InsteadOf500()
    {
        // Cấu hình đủ để app khởi động; DB trỏ tới địa chỉ không tồn tại.
        // Trước khi sửa, endpoint gọi DB -> catch -> 500. Sau khi sửa phải luôn 404.
        Environment.SetEnvironmentVariable(
            "JwtSettings__Secret", "test_secret_key_at_least_32_chars_long_1234567890");
        Environment.SetEnvironmentVariable(
            "ConnectionStrings__DefaultConnection",
            "Server=tcp:127.0.0.1,1;Database=missing;User Id=sa;Password=invalid;TrustServerCertificate=True;Connect Timeout=1;");

        await using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync("/api/auth/register", new
        {
            email = "nobody@example.com",
            password = "secret1",
            fullName = "Nobody"
        });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
