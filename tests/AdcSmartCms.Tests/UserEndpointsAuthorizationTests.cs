using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.IdentityModel.Tokens;
using Xunit;

namespace AdcSmartCms.Tests;

/// <summary>
/// T04b: POST/PUT/DELETE /api/users yêu cầu quyền Super Admin (chặn leo thang đặc quyền).
/// Guard chạy trước khi chạm DB nên không cần SQL Server thật.
/// </summary>
public sealed class UserEndpointsAuthorizationTests
{
    private const string Secret = "test_secret_key_at_least_32_chars_long_1234567890";

    private static HttpClient CreateClient()
    {
        Environment.SetEnvironmentVariable("JwtSettings__Secret", Secret);
        // DB không tồn tại: nếu guard không chặn, request sẽ lỗi 500 thay vì 403/401.
        Environment.SetEnvironmentVariable(
            "ConnectionStrings__DefaultConnection",
            "Server=tcp:127.0.0.1,1;Database=missing;User Id=sa;Password=invalid;TrustServerCertificate=True;Connect Timeout=1;");

        var factory = new WebApplicationFactory<Program>();
        return factory.CreateClient();
    }

    private static string CreateToken(bool isSuperAdmin)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(Secret));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            issuer: "AdcSmartCms",
            audience: "AdcSmartCmsClients",
            claims: new[]
            {
                new Claim(ClaimTypes.NameIdentifier, Guid.NewGuid().ToString()),
                new Claim(ClaimTypes.Email, "user@example.com"),
                new Claim("is_super_admin", isSuperAdmin ? "true" : "false")
            },
            expires: DateTime.UtcNow.AddMinutes(10),
            signingCredentials: creds);
        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    [Fact]
    public async Task PostUser_WithoutToken_ReturnsUnauthorized()
    {
        using var client = CreateClient();
        using var response = await client.PostAsJsonAsync("/api/users", new
        {
            email = "attacker@example.com",
            password = "secret1",
            fullName = "Attacker",
            isSuperAdmin = true,
            isActive = true
        });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task PostUser_AsNonSuperAdmin_ReturnsForbidden()
    {
        using var client = CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", CreateToken(isSuperAdmin: false));

        using var response = await client.PostAsJsonAsync("/api/users", new
        {
            email = "attacker@example.com",
            password = "secret1",
            fullName = "Attacker",
            isSuperAdmin = true,
            isActive = true
        });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task DeleteUser_AsNonSuperAdmin_ReturnsForbidden()
    {
        using var client = CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", CreateToken(isSuperAdmin: false));

        using var response = await client.DeleteAsync($"/api/users/{Guid.NewGuid()}");
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task AssignRole_AsNonSuperAdmin_ReturnsForbidden()
    {
        using var client = CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", CreateToken(isSuperAdmin: false));

        using var response = await client.PostAsJsonAsync(
            $"/api/rbac/users/{Guid.NewGuid()}/roles",
            new { roleId = Guid.NewGuid() });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }
}
