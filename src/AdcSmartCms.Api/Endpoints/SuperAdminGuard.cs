using System.Security.Claims;

namespace AdcSmartCms.Api.Endpoints;

/// <summary>
/// Guard dùng chung cho các endpoint quản trị nguy hiểm (quản lý user, RBAC).
/// Yêu cầu claim JWT `is_super_admin = "true"` để chặn leo thang đặc quyền.
/// </summary>
internal static class SuperAdminGuard
{
    public static bool IsSuperAdmin(ClaimsPrincipal user) =>
        string.Equals(user.FindFirst("is_super_admin")?.Value, "true", StringComparison.OrdinalIgnoreCase);

    /// <summary>Trả IResult 403 nếu không phải super admin; null nếu hợp lệ.</summary>
    public static IResult? Forbid(HttpContext http) =>
        IsSuperAdmin(http.User)
            ? null
            : Results.Json(new { error = "Chỉ Super Admin được thực hiện thao tác này." },
                statusCode: StatusCodes.Status403Forbidden);
}
