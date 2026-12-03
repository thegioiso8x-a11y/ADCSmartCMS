using System.Text.Json;
using System.Globalization;
using AdcSmartCms.Application.Forms;

namespace AdcSmartCms.Api.Endpoints;

public static class FormEndpoints
{
    public static IEndpointRouteBuilder MapFormEndpoints(this IEndpointRouteBuilder app)
    {
        // POST /api/forms/{formCode}/submit?siteId=...: nhận mọi cặp key-value, lưu vào cms_form_submissions.
        app.MapPost("/api/forms/{formCode}/submit", async (
            string formCode,
            Guid? siteId,
            JsonElement body,
            HttpContext http,
            IFormRepository repo,
            CancellationToken ct) =>
        {
            if (siteId is null || siteId == Guid.Empty)
                return Results.BadRequest(new { error = "siteId là bắt buộc." });
            if (string.IsNullOrWhiteSpace(formCode))
                return Results.BadRequest(new { error = "formCode là bắt buộc." });
            if (body.ValueKind != JsonValueKind.Object)
                return Results.BadRequest(new { error = "Body phải là JSON object (các cặp key-value)." });

            // Validate theo fields_schema của form (required + kiểu dữ liệu cơ bản).
            var form = await repo.GetActiveFormByCodeAsync(siteId.Value, formCode.Trim(), ct);
            if (form is null)
                return Results.NotFound(new { error = $"Không tìm thấy form '{formCode}' (hoặc form đang tắt) cho site '{siteId}'." });

            var fieldErrors = ValidateSubmission(body, form.FieldsSchema);
            if (fieldErrors.Count > 0)
                return Results.BadRequest(new { error = "Dữ liệu form không hợp lệ.", fields = fieldErrors });

            // Metadata nguồn truy cập (UTM, page URL, IP, UserAgent) - tùy chọn.
            var tracking = JsonSerializer.Serialize(new
            {
                page_url = http.Request.Headers.Referer.ToString(),
                ip = http.Connection.RemoteIpAddress?.ToString(),
                user_agent = http.Request.Headers.UserAgent.ToString()
            }, JsonSerializerOptions.Web);

            var result = await repo.SubmitAsync(siteId.Value, formCode.Trim(), body, tracking, ct);
            return result is null
                ? Results.NotFound(new { error = $"Không tìm thấy form '{formCode}' (hoặc form đang tắt) cho site '{siteId}'." })
                : Results.Json(result, statusCode: StatusCodes.Status201Created);
        }).RequireRateLimiting("form-submit").AllowAnonymous();

        // ---------- CRUD định nghĩa form (cms_forms) ----------

        // GET /api/forms?siteId=...: danh sách form của site.
        app.MapGet("/api/forms", async (Guid? siteId, IFormRepository repo, CancellationToken ct) =>
        {
            if (siteId is null || siteId == Guid.Empty)
                return Results.BadRequest(new { error = "siteId là bắt buộc." });

            return Results.Ok(await repo.GetFormsAsync(siteId.Value, ct));
        }).RequireAuthorization();

        // GET /api/forms/{formId}: chi tiết 1 form.
        app.MapGet("/api/forms/{formId:guid}", async (Guid formId, IFormRepository repo, CancellationToken ct) =>
        {
            var form = await repo.GetFormByIdAsync(formId, ct);
            return form is null
                ? Results.NotFound(new { error = $"Không tìm thấy form '{formId}'." })
                : Results.Ok(form);
        }).RequireAuthorization();

        // POST /api/forms: tạo định nghĩa form mới.
        app.MapPost("/api/forms", async (CreateFormRequest request, IFormRepository repo, CancellationToken ct) =>
        {
            if (request.SiteId == Guid.Empty)
                return Results.BadRequest(new { error = "siteId là bắt buộc." });
            if (string.IsNullOrWhiteSpace(request.FormCode))
                return Results.BadRequest(new { error = "formCode là bắt buộc." });
            if (string.IsNullOrWhiteSpace(request.FormName))
                return Results.BadRequest(new { error = "formName là bắt buộc." });

            FormDto? created;
            try
            {
                created = await repo.CreateFormAsync(request, ct);
            }
            catch (ArgumentException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }
            catch (Microsoft.Data.SqlClient.SqlException)
            {
                // CHECK constraint ISJSON trong DB bắt chuỗi JSON sai định dạng (không lộ chi tiết SQL).
                return Results.BadRequest(new { error = "Dữ liệu JSON không hợp lệ." });
            }

            return created is null
                ? Results.Conflict(new { error = $"formCode '{request.FormCode}' đã tồn tại trong site." })
                : Results.Json(created, statusCode: StatusCodes.Status201Created);
        }).RequireAuthorization();

        // PUT /api/forms/{formId}: cập nhật định nghĩa form.
        app.MapPut("/api/forms/{formId:guid}", async (Guid formId, UpdateFormRequest request, IFormRepository repo, CancellationToken ct) =>
        {
            bool updated;
            try
            {
                updated = await repo.UpdateFormAsync(formId, request, ct);
            }
            catch (ArgumentException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }
            catch (Microsoft.Data.SqlClient.SqlException)
            {
                return Results.BadRequest(new { error = "Dữ liệu JSON không hợp lệ." });
            }

            return updated
                ? Results.Ok(new { formId, status = "updated" })
                : Results.NotFound(new { error = $"Không tìm thấy form '{formId}'." });
        }).RequireAuthorization();

        // DELETE /api/forms/{formId}: xóa form (cascade xóa submissions).
        app.MapDelete("/api/forms/{formId:guid}", async (Guid formId, IFormRepository repo, CancellationToken ct) =>
        {
            var deleted = await repo.DeleteFormAsync(formId, ct);
            return deleted
                ? Results.Ok(new { formId, status = "deleted" })
                : Results.NotFound(new { error = $"Không tìm thấy form '{formId}'." });
        }).RequireAuthorization();

        return app;
    }

    /// <summary>
    /// Validate body theo fields_schema của form (array hoặc object có 'fields').
    /// Hỗ trợ name/field_key, required, type: text|textarea|email|tel|number. Trả danh sách lỗi (rỗng = hợp lệ).
    /// </summary>
    private static List<string> ValidateSubmission(JsonElement body, string? fieldsSchema)
    {
        var errors = new List<string>();
        var fields = ParseFieldSchema(fieldsSchema);
        foreach (var field in fields)
        {
            var name = ReadString(field, "name") ?? ReadString(field, "field_key");
            if (string.IsNullOrWhiteSpace(name)) continue;

            var required = field.TryGetProperty("required", out var req) && req.ValueKind == JsonValueKind.True;
            var type = (ReadString(field, "type") ?? "text").Trim().ToLowerInvariant();
            var hasValue = body.TryGetProperty(name, out var value)
                           && value.ValueKind is not (JsonValueKind.Null or JsonValueKind.Undefined)
                           && !(value.ValueKind == JsonValueKind.String && string.IsNullOrWhiteSpace(value.GetString()));

            if (!hasValue)
            {
                if (required) errors.Add($"Thiếu trường bắt buộc '{name}'.");
                continue;
            }

            switch (type)
            {
                case "email" when value.ValueKind != JsonValueKind.String || !value.GetString()!.Contains('@'):
                    errors.Add($"'{name}' phải là email hợp lệ.");
                    break;
                case "tel" when value.ValueKind != JsonValueKind.String || value.GetString()!.Count(char.IsDigit) < 8:
                    errors.Add($"'{name}' phải là số điện thoại hợp lệ.");
                    break;
                case "number" when value.ValueKind != JsonValueKind.Number
                    && (value.ValueKind != JsonValueKind.String
                        || !decimal.TryParse(value.GetString(), NumberStyles.Any, CultureInfo.InvariantCulture, out _)):
                    errors.Add($"'{name}' phải là số.");
                    break;
                case "text" or "textarea" when value.ValueKind != JsonValueKind.String:
                    errors.Add($"'{name}' phải là chuỗi.");
                    break;
            }
        }

        return errors;
    }

    /// <summary>Lấy mảng field definition từ fields_schema (array hoặc { fields: [...] }); lỗi JSON => rỗng.</summary>
    private static IEnumerable<JsonElement> ParseFieldSchema(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return Array.Empty<JsonElement>();
        try
        {
            using var doc = JsonDocument.Parse(raw);
            var root = doc.RootElement;
            var array = root.ValueKind == JsonValueKind.Array
                ? root
                : root.ValueKind == JsonValueKind.Object && root.TryGetProperty("fields", out var inner) && inner.ValueKind == JsonValueKind.Array
                    ? inner
                    : default;
            if (array.ValueKind != JsonValueKind.Array) return Array.Empty<JsonElement>();
            return array.EnumerateArray()
                .Where(e => e.ValueKind == JsonValueKind.Object)
                .Select(e => e.Clone())
                .ToList();
        }
        catch (JsonException)
        {
            return Array.Empty<JsonElement>();
        }
    }

    private static string? ReadString(JsonElement obj, string property) =>
        obj.TryGetProperty(property, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
}
