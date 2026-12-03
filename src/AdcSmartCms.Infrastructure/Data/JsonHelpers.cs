using System.Text.Json;

namespace AdcSmartCms.Infrastructure.Data;

/// <summary>
/// Helper JSON dùng chung cho các Dapper repository (gom từ Content/Menu/Ecommerce — T40).
/// Tránh lặp code serialize/chuẩn hóa chuỗi JSON trước khi ghi vào cột CHECK ISJSON(..., OBJECT).
/// </summary>
internal static class JsonHelpers
{
    /// <summary>
    /// Serialize JsonElement thành chuỗi JSON object; null/undefined -> "{}".
    /// Ném exception từ <paramref name="errorFactory"/> nếu không phải JSON object.
    /// </summary>
    public static string ToJsonObject(JsonElement? element, Func<string, Exception> errorFactory)
    {
        if (element is not { } e || e.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
            return "{}";
        if (e.ValueKind != JsonValueKind.Object)
            throw errorFactory("Giá trị phải là JSON object.");
        return e.GetRawText();
    }

    /// <summary>
    /// Chuẩn hóa chuỗi JSON đầu vào: rỗng/không parse được/không phải object -> "{}"
    /// (tránh vi phạm CHECK ISJSON khi ghi DB).
    /// </summary>
    public static string NormalizeJsonObject(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "{}";
        try
        {
            using var doc = JsonDocument.Parse(raw);
            return doc.RootElement.ValueKind == JsonValueKind.Object ? raw : "{}";
        }
        catch (JsonException)
        {
            return "{}";
        }
    }
}
