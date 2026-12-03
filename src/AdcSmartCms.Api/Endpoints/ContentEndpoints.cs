using AdcSmartCms.Api.Contracts;
using AdcSmartCms.Application.Content;

namespace AdcSmartCms.Api.Endpoints;

public static class ContentEndpoints
{
    public static IEndpointRouteBuilder MapContentEndpoints(this IEndpointRouteBuilder app)
    {
        // GET /api/content-types?siteId=...: danh sách content type (dùng chung + riêng của site nếu có siteId).
        app.MapGet("/api/content-types", async (Guid? siteId, IContentRepository repo, CancellationToken ct) =>
            Results.Ok(await repo.GetContentTypesAsync(siteId, ct))).AllowAnonymous();

        // GET /api/content-types/{apiId}/fields?siteId=...: danh sách trường động của 1 content type.
        app.MapGet("/api/content-types/{apiId}/fields", async (string apiId, Guid? siteId, IContentRepository repo, CancellationToken ct) =>
        {
            var fields = await repo.GetFieldsAsync(apiId, siteId, ct);
            return fields is null
                ? Results.NotFound(new { error = $"Không tìm thấy content type api_id '{apiId}'." })
                : Results.Ok(fields);
        }).AllowAnonymous();

        // ---------- CRUD Content Types ----------

        // POST /api/content-types: tạo content type mới.
        app.MapPost("/api/content-types", async (CreateContentTypeRequest request, IContentRepository repo, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.ApiId))
                return Results.BadRequest(new { error = "apiId là bắt buộc." });
            if (string.IsNullOrWhiteSpace(request.DisplayName))
                return Results.BadRequest(new { error = "displayName là bắt buộc." });

            var created = await repo.CreateContentTypeAsync(request, ct);
            return created is null
                ? Results.Conflict(new { error = $"apiId '{request.ApiId}' đã tồn tại." })
                : Results.Json(created, statusCode: StatusCodes.Status201Created);
        }).RequireAuthorization();

        // PUT /api/content-types/{id}: cập nhật content type.
        app.MapPut("/api/content-types/{id:guid}", async (Guid id, UpdateContentTypeRequest request, IContentRepository repo, CancellationToken ct) =>
        {
            var updated = await repo.UpdateContentTypeAsync(id, request, ct);
            return updated
                ? Results.Ok(new { id, status = "updated" })
                : Results.NotFound(new { error = $"Không tìm thấy content type '{id}'." });
        }).RequireAuthorization();

        // DELETE /api/content-types/{id}: xóa content type (cascade xóa fields).
        app.MapDelete("/api/content-types/{id:guid}", async (Guid id, IContentRepository repo, CancellationToken ct) =>
        {
            var deleted = await repo.DeleteContentTypeAsync(id, ct);
            return deleted
                ? Results.Ok(new { id, status = "deleted" })
                : Results.NotFound(new { error = $"Không tìm thấy content type '{id}'." });
        }).RequireAuthorization();

        // ---------- CRUD Fields ----------

        // POST /api/content-types/{contentTypeId}/fields: tạo field mới.
        app.MapPost("/api/content-types/{contentTypeId:guid}/fields", async (Guid contentTypeId, CreateFieldRequest request, IContentRepository repo, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.FieldKey))
                return Results.BadRequest(new { error = "fieldKey là bắt buộc." });
            if (string.IsNullOrWhiteSpace(request.DisplayLabel))
                return Results.BadRequest(new { error = "displayLabel là bắt buộc." });
            if (string.IsNullOrWhiteSpace(request.FieldType))
                return Results.BadRequest(new { error = "fieldType là bắt buộc." });

            var created = await repo.CreateFieldAsync(contentTypeId, request, ct);
            return created is null
                ? Results.Conflict(new { error = "Content type không tồn tại hoặc fieldKey đã tồn tại." })
                : Results.Json(created, statusCode: StatusCodes.Status201Created);
        }).RequireAuthorization();

        // PUT /api/content-types/fields/{fieldId}: cập nhật field.
        app.MapPut("/api/content-types/fields/{fieldId:guid}", async (Guid fieldId, UpdateFieldRequest request, IContentRepository repo, CancellationToken ct) =>
        {
            var updated = await repo.UpdateFieldAsync(fieldId, request, ct);
            return updated
                ? Results.Ok(new { fieldId, status = "updated" })
                : Results.NotFound(new { error = $"Không tìm thấy field '{fieldId}'." });
        }).RequireAuthorization();

        // DELETE /api/content-types/fields/{fieldId}: xóa field.
        app.MapDelete("/api/content-types/fields/{fieldId:guid}", async (Guid fieldId, IContentRepository repo, CancellationToken ct) =>
        {
            var deleted = await repo.DeleteFieldAsync(fieldId, ct);
            return deleted
                ? Results.Ok(new { fieldId, status = "deleted" })
                : Results.NotFound(new { error = $"Không tìm thấy field '{fieldId}'." });
        }).RequireAuthorization();

        // POST /api/entries: tạo entry (base_data + localized_data JSON) rồi đồng bộ index qua SP.
        app.MapPost("/api/entries", async (CreateEntryRequest request, IContentRepository repo, CancellationToken ct) =>
        {
            if (request.SiteId == Guid.Empty)
                return Results.BadRequest(new { error = "siteId là bắt buộc." });
            if (string.IsNullOrWhiteSpace(request.ContentTypeApiId))
                return Results.BadRequest(new { error = "contentTypeApiId là bắt buộc." });

            CreateEntryResult? result;
            try
            {
                result = await repo.CreateEntryAsync(request, ct);
            }
            catch (ArgumentException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }
            catch (Microsoft.Data.SqlClient.SqlException ex) when (ex.Number is 2601 or 2627)
            {
                // IX_entry_locales_site_slug: slug trùng trong cùng site + locale.
                return Results.Conflict(new { error = $"Slug '{request.Slug}' đã tồn tại trong site này." });
            }

            return result is null
                ? Results.NotFound(new { error = $"Không tìm thấy content type api_id '{request.ContentTypeApiId}'." })
                : Results.Json(new { entryId = result.EntryId, localeId = result.LocaleId, contentTypeId = result.ContentTypeId, status = result.Status },
                    statusCode: StatusCodes.Status201Created);
        }).RequireAuthorization();

        // GET /api/entries/{entryId}: chi tiết 1 entry theo locale (mặc định 'vi').
        app.MapGet("/api/entries/{entryId:guid}", async (Guid entryId, string? locale, IContentRepository repo, CancellationToken ct) =>
        {
            var loc = string.IsNullOrWhiteSpace(locale) ? "vi" : locale.Trim();
            var entry = await repo.GetEntryByIdAsync(entryId, loc, ct);
            return entry is null
                ? Results.NotFound(new { error = $"Không tìm thấy entry '{entryId}' với locale '{loc}'." })
                : Results.Ok(entry);
        }).RequireAuthorization();

        // GET /api/entries/by-slug?siteId=&contentTypeApiId=&slug=&locale=: entry published theo slug.
        // Public detail dùng endpoint này thay vì quét tối đa 100 bản ghi từ /api/entries/filter.
        app.MapGet("/api/entries/by-slug", async (
            Guid? siteId,
            string? contentTypeApiId,
            string? slug,
            string? locale,
            IContentRepository repo,
            CancellationToken ct) =>
        {
            if (siteId is null || siteId == Guid.Empty)
                return Results.BadRequest(new { error = "siteId là bắt buộc." });
            if (string.IsNullOrWhiteSpace(contentTypeApiId))
                return Results.BadRequest(new { error = "contentTypeApiId là bắt buộc." });
            if (string.IsNullOrWhiteSpace(slug))
                return Results.BadRequest(new { error = "slug là bắt buộc." });

            var entry = await repo.GetPublishedEntryBySlugAsync(
                siteId.Value,
                contentTypeApiId.Trim(),
                slug.Trim(),
                string.IsNullOrWhiteSpace(locale) ? "vi" : locale.Trim(),
                ct);

            return entry is null
                ? Results.NotFound(new { error = $"Không tìm thấy entry published với slug '{slug}'." })
                : Results.Ok(entry);
        }).AllowAnonymous();

        // GET /api/entries/filter: gọi SP usp_cms_dynamic_filter_entries (bộ lọc đa chiều + facet counts).
        app.MapGet("/api/entries/filter", async (
            Guid? siteId,
            string? contentTypeApiId,
            string? status,
            string? locale,
            string? keyword,
            string? filtersJson,
            string? sortField,
            string? sortDir,
            int? pageIndex,
            int? pageSize,
            HttpContext http,
            IContentRepository repo,
            CancellationToken ct) =>
        {
            if (siteId is null || siteId == Guid.Empty)
                return Results.BadRequest(new { error = "siteId là bắt buộc." });

            // status: bỏ trống => chỉ published (public); 'all' => mọi trạng thái (admin); hoặc 1 trạng thái cụ thể.
            var allowedStatuses = new[] { "all", "draft", "in_review", "approved", "scheduled", "published", "archived" };
            var isAuthenticated = http.User.Identity?.IsAuthenticated == true;
            var normalizedStatus = !isAuthenticated
                ? "published"
                : string.IsNullOrWhiteSpace(status) ? null : status.Trim().ToLowerInvariant();
            if (normalizedStatus is not null && !allowedStatuses.Contains(normalizedStatus))
                return Results.BadRequest(new { error = $"status không hợp lệ. Hợp lệ: {string.Join(", ", allowedStatuses)}." });

            // Giới hạn payload bộ lọc để request lớn không làm chậm/treo stored procedure.
            const int maxFiltersJsonLength = 8000;
            if (filtersJson is { Length: > maxFiltersJsonLength })
                return Results.BadRequest(new { error = $"filtersJson vượt quá {maxFiltersJsonLength} ký tự." });

            // sortField: chỉ nhận định danh an toàn (published_at/title hoặc field_key số).
            var normalizedSortField = string.IsNullOrWhiteSpace(sortField) ? "published_at" : sortField.Trim();
            if (!System.Text.RegularExpressions.Regex.IsMatch(normalizedSortField, "^[A-Za-z][A-Za-z0-9_]{0,99}$"))
                return Results.BadRequest(new { error = "sortField không hợp lệ (chỉ cho phép chữ, số, dấu _)." });

            // sortDir: chỉ ASC/DESC.
            var normalizedSortDir = string.IsNullOrWhiteSpace(sortDir) ? "DESC" : sortDir.Trim().ToUpperInvariant();
            if (normalizedSortDir is not ("ASC" or "DESC"))
                return Results.BadRequest(new { error = "sortDir chỉ nhận giá trị ASC hoặc DESC." });

            // contentTypeApiId là tùy chọn: null => lấy toàn bộ entry của site (mọi content type).
            var query = new FilterEntriesQuery(
                SiteId: siteId.Value,
                ContentTypeApiId: string.IsNullOrWhiteSpace(contentTypeApiId) ? null : contentTypeApiId.Trim(),
                Status: normalizedStatus,
                Locale: string.IsNullOrWhiteSpace(locale) ? "vi" : locale.Trim(),
                Keyword: string.IsNullOrWhiteSpace(keyword) ? null : keyword.Trim(),
                FiltersJson: string.IsNullOrWhiteSpace(filtersJson) ? null : filtersJson,
                SortField: normalizedSortField,
                SortDir: normalizedSortDir,
                PageIndex: pageIndex is null or < 1 ? 1 : pageIndex.Value,
                // Chặn pageSize quá lớn (tối đa 100) để tránh truy vấn nặng.
                PageSize: pageSize is null or < 1 ? 10 : Math.Min(pageSize.Value, 100));

            var result = await repo.FilterEntriesAsync(query, ct);
            return Results.Ok(new { items = result.Items, facets = result.Facets });
        }).AllowAnonymous();

        // PUT /api/entries/{entryId}/status: đổi trạng thái workflow; published -> set published_at.
        app.MapPut("/api/entries/{entryId:guid}/status", async (Guid entryId, UpdateStatusRequest request, IContentRepository repo, CancellationToken ct) =>
        {
            var allowed = new[] { "draft", "in_review", "approved", "scheduled", "published", "archived" };
            var status = request.Status?.Trim().ToLowerInvariant();
            if (string.IsNullOrEmpty(status) || !allowed.Contains(status))
                return Results.BadRequest(new { error = $"status không hợp lệ. Hợp lệ: {string.Join(", ", allowed)}." });

            var result = await repo.UpdateStatusAsync(entryId, status, ct);
            return result is null
                ? Results.NotFound(new { error = $"Không tìm thấy entry '{entryId}'." })
                : Results.Ok(new { entryId = result.EntryId, status = result.Status, publishedAt = result.PublishedAt });
        }).RequireAuthorization();

        // PUT /api/entries/{entryId}: cập nhật entry (base_data + locale title/slug/localized_data) rồi đồng bộ index.
        app.MapPut("/api/entries/{entryId:guid}", async (Guid entryId, UpdateEntryRequest request, IContentRepository repo, CancellationToken ct) =>
        {
            var baseData = NormalizeJsonObject(request.BaseData);
            var localizedData = NormalizeJsonObject(request.LocalizedData);
            var locale = string.IsNullOrWhiteSpace(request.Locale) ? "vi" : request.Locale.Trim();

            bool updated;
            try
            {
                updated = await repo.UpdateEntryAsync(
                    entryId,
                    request.Title ?? string.Empty,
                    request.Slug ?? string.Empty,
                    baseData,
                    localizedData,
                    locale,
                    ct);
            }
            catch (Microsoft.Data.SqlClient.SqlException ex) when (ex.Number is 2601 or 2627)
            {
                // IX_entry_locales_site_slug: slug trùng trong cùng site + locale.
                return Results.Conflict(new { error = $"Slug '{request.Slug}' đã tồn tại trong site này." });
            }

            return updated
                ? Results.Ok(new { entryId, status = "updated", locale })
                : Results.NotFound(new { error = $"Không tìm thấy entry '{entryId}'." });
        }).RequireAuthorization();

        // DELETE /api/entries/{entryId}: xóa entry (bảng con xóa theo CASCADE).
        app.MapDelete("/api/entries/{entryId:guid}", async (Guid entryId, IContentRepository repo, CancellationToken ct) =>
        {
            var deleted = await repo.DeleteEntryAsync(entryId, ct);
            return deleted
                ? Results.Ok(new { entryId, status = "deleted" })
                : Results.NotFound(new { error = $"Không tìm thấy entry '{entryId}'." });
        }).RequireAuthorization();

        // GET /api/entries/{entryId}/versions: lịch sử phiên bản (version_number DESC).
        app.MapGet("/api/entries/{entryId:guid}/versions", async (Guid entryId, IContentRepository repo, CancellationToken ct) =>
            Results.Ok(await repo.GetVersionsAsync(entryId, ct))).RequireAuthorization();

        // ---------- Page Builder: cms_entry_blocks ----------

        // GET /api/entries/{entryId}/blocks?locale=vi: danh sách khối của entry theo locale (sort_order ASC).
        // AllowAnonymous: Public Website cần đọc blocks để render Page Builder.
        app.MapGet("/api/entries/{entryId:guid}/blocks", async (Guid entryId, string? locale, IContentRepository repo, CancellationToken ct) =>
        {
            var loc = string.IsNullOrWhiteSpace(locale) ? "vi" : locale.Trim();
            return Results.Ok(await repo.GetBlocksAsync(entryId, loc, ct));
        }).AllowAnonymous();

        // POST /api/entries/{entryId}/blocks: tạo khối mới cho entry.
        app.MapPost("/api/entries/{entryId:guid}/blocks", async (Guid entryId, CreateBlockRequest request, IContentRepository repo, CancellationToken ct) =>
        {
            if (request.ComponentTypeId == Guid.Empty)
                return Results.BadRequest(new { error = "componentTypeId là bắt buộc." });

            EntryBlockDto? created;
            try
            {
                created = await repo.CreateBlockAsync(entryId, request, ct);
            }
            catch (ArgumentException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }

            return created is null
                ? Results.NotFound(new { error = $"Không tìm thấy entry '{entryId}' hoặc component type '{request.ComponentTypeId}'." })
                : Results.Json(created, statusCode: StatusCodes.Status201Created);
        }).RequireAuthorization();

        // PUT /api/blocks/{blockId}: cập nhật khối (null = giữ nguyên).
        app.MapPut("/api/blocks/{blockId:guid}", async (Guid blockId, UpdateBlockRequest request, IContentRepository repo, CancellationToken ct) =>
        {
            EntryBlockDto? updated;
            try
            {
                updated = await repo.UpdateBlockAsync(blockId, request, ct);
            }
            catch (ArgumentException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }

            return updated is null
                ? Results.NotFound(new { error = $"Không tìm thấy block '{blockId}'." })
                : Results.Ok(updated);
        }).RequireAuthorization();

        // DELETE /api/blocks/{blockId}: xóa khối.
        app.MapDelete("/api/blocks/{blockId:guid}", async (Guid blockId, IContentRepository repo, CancellationToken ct) =>
        {
            var deleted = await repo.DeleteBlockAsync(blockId, ct);
            return deleted
                ? Results.Ok(new { blockId, status = "deleted" })
                : Results.NotFound(new { error = $"Không tìm thấy block '{blockId}'." });
        }).RequireAuthorization();

        // PUT /api/entries/{entryId}/blocks/batch: lưu toàn bộ Page Builder trong 1 transaction.
        // Gửi danh sách khối cuối cùng; backend tự tạo/cập nhật/xóa + map component type theo zone_key.
        app.MapPut("/api/entries/{entryId:guid}/blocks/batch", async (
            Guid entryId,
            SaveBlocksBatchRequest request,
            IContentRepository repo,
            CancellationToken ct) =>
        {
            SaveBlocksBatchResult? result;
            if (request.Blocks is null)
                return Results.BadRequest(new { error = "blocks là bắt buộc." });

            try
            {
                result = await repo.SaveBlocksBatchAsync(entryId, request, ct);
            }
            catch (ArgumentException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }

            return result is null
                ? Results.NotFound(new { error = $"Không tìm thấy entry '{entryId}'." })
                : Results.Ok(result);
        }).RequireAuthorization();

        return app;
    }

    /// <summary>Chuẩn hóa chuỗi JSON đầu vào: rỗng/không phải object -> "{}" (tránh vi phạm CHECK ISJSON).</summary>
    private static string NormalizeJsonObject(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "{}";
        try
        {
            using var doc = System.Text.Json.JsonDocument.Parse(raw);
            return doc.RootElement.ValueKind == System.Text.Json.JsonValueKind.Object ? raw : "{}";
        }
        catch (System.Text.Json.JsonException)
        {
            return "{}";
        }
    }
}
