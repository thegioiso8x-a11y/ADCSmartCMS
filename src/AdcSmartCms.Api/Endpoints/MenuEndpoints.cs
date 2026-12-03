using System.Text.Json;
using AdcSmartCms.Application.Menus;

namespace AdcSmartCms.Api.Endpoints;

public static class MenuEndpoints
{
    public static IEndpointRouteBuilder MapMenuEndpoints(this IEndpointRouteBuilder app)
    {
        // GET /api/menus?siteId=...&menuCode=...: trả về cây menu đa cấp (sắp theo hierarchy_path).
        app.MapGet("/api/menus", async (Guid? siteId, string? menuCode, IMenuRepository repo, CancellationToken ct) =>
        {
            if (siteId is null || siteId == Guid.Empty)
                return Results.BadRequest(new { error = "siteId là bắt buộc." });
            if (string.IsNullOrWhiteSpace(menuCode))
                return Results.BadRequest(new { error = "menuCode là bắt buộc." });

            var menu = await repo.GetMenuAsync(siteId.Value, menuCode.Trim(), ct);
            if (menu is null)
                return Results.NotFound(new { error = $"Không tìm thấy menu '{menuCode}' cho site '{siteId}'." });

            var flat = await repo.GetMenuItemsAsync(menu.Id, ct);

            // Resolve href thật cho link_type 'entry'/'collection' từ route_slug + entry slug (1 query, không N+1).
            var targetIds = flat
                .Where(i => i.TargetEntryId is not null && i.LinkType is "entry" or "collection")
                .Select(i => i.TargetEntryId!.Value)
                .ToList();
            var links = await repo.GetEntryLinksAsync(siteId.Value, targetIds, ct);

            var tree = BuildTree(flat);
            ResolveMenuUrls(tree, links);
            return Results.Ok(new MenuTreeResult(menu, tree));
        }).AllowAnonymous();

        // GET /api/menus/list?siteId=...: danh sách tất cả menu của site (mới nhất trước).
        app.MapGet("/api/menus/list", async (Guid? siteId, IMenuRepository repo, CancellationToken ct) =>
        {
            if (siteId is null || siteId == Guid.Empty)
                return Results.BadRequest(new { error = "siteId là bắt buộc." });

            return Results.Ok(await repo.GetMenusBySiteAsync(siteId.Value, ct));
        }).AllowAnonymous();

        // POST /api/menus: tạo menu mới (code, name).
        app.MapPost("/api/menus", async (CreateMenuRequest request, IMenuRepository repo, CancellationToken ct) =>
        {
            if (request.SiteId == Guid.Empty)
                return Results.BadRequest(new { error = "siteId là bắt buộc." });
            if (string.IsNullOrWhiteSpace(request.MenuCode))
                return Results.BadRequest(new { error = "menuCode là bắt buộc." });
            if (string.IsNullOrWhiteSpace(request.MenuName))
                return Results.BadRequest(new { error = "menuName là bắt buộc." });

            var menu = await repo.CreateMenuAsync(request, ct);
            return menu is null
                ? Results.Conflict(new { error = $"menuCode '{request.MenuCode}' đã tồn tại trong site." })
                : Results.Json(menu, statusCode: StatusCodes.Status201Created);
        }).RequireAuthorization();

        // PUT /api/menus/{menuId}: cập nhật menu gốc (menu_name, is_active).
        app.MapPut("/api/menus/{menuId:guid}", async (Guid menuId, UpdateMenuRequest request, IMenuRepository repo, CancellationToken ct) =>
        {
            var updated = await repo.UpdateMenuAsync(menuId, request, ct);
            return updated
                ? Results.Ok(new { menuId, status = "updated" })
                : Results.NotFound(new { error = "Không tìm thấy menu." });
        }).RequireAuthorization();

        // POST /api/menus/{menuId}/items: tạo menu item (parent_id, label đa ngôn ngữ, link_type, target/custom_url).
        app.MapPost("/api/menus/{menuId:guid}/items", async (Guid menuId, CreateMenuItemRequest request, IMenuRepository repo, CancellationToken ct) =>
        {
            var linkType = request.LinkType?.Trim().ToLowerInvariant();
            var allowed = new[] { "entry", "collection", "custom" };
            if (string.IsNullOrEmpty(linkType) || !allowed.Contains(linkType))
                return Results.BadRequest(new { error = $"linkType không hợp lệ. Hợp lệ: {string.Join(", ", allowed)}." });

            if (linkType is ("entry" or "collection") && request.TargetEntryId is null)
                return Results.BadRequest(new { error = "linkType 'entry'/'collection' yêu cầu targetEntryId." });
            if (linkType == "custom" && string.IsNullOrWhiteSpace(request.CustomUrl))
                return Results.BadRequest(new { error = "linkType 'custom' yêu cầu customUrl." });

            CreateMenuItemResult? result;
            try
            {
                result = await repo.CreateMenuItemAsync(menuId, request with { LinkType = linkType }, ct);
            }
            catch (ArgumentException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }

            return result is null
                ? Results.NotFound(new { error = $"Không tìm thấy menu '{menuId}' hoặc parentId không thuộc menu này." })
                : Results.Json(result, statusCode: StatusCodes.Status201Created);
        }).RequireAuthorization();

        // PUT /api/menus/{menuId}/items/{itemId}: cập nhật mục menu
        // (title_locales, link_type, target_entry_id, custom_url, sort_order, target_blank, is_visible).
        app.MapPut("/api/menus/{menuId:guid}/items/{itemId:guid}", async (
            Guid menuId, Guid itemId, UpdateMenuItemRequest request, IMenuRepository repo, CancellationToken ct) =>
        {
            // Validate như create: linkType thuộc whitelist + đúng target/customUrl đi kèm.
            var linkType = string.IsNullOrWhiteSpace(request.LinkType) ? null : request.LinkType.Trim().ToLowerInvariant();
            if (linkType is not null)
            {
                var allowed = new[] { "entry", "collection", "custom" };
                if (!allowed.Contains(linkType))
                    return Results.BadRequest(new { error = $"linkType không hợp lệ. Hợp lệ: {string.Join(", ", allowed)}." });
                if (linkType is ("entry" or "collection") && request.TargetEntryId is null)
                    return Results.BadRequest(new { error = "linkType 'entry'/'collection' yêu cầu targetEntryId." });
                if (linkType == "custom" && string.IsNullOrWhiteSpace(request.CustomUrl))
                    return Results.BadRequest(new { error = "linkType 'custom' yêu cầu customUrl." });
            }

            bool updated;
            try
            {
                updated = await repo.UpdateMenuItemAsync(menuId, itemId, request with { LinkType = linkType }, ct);
            }
            catch (CircularReferenceException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }
            catch (ArgumentException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }

            return updated
                ? Results.Ok(new { itemId, status = "updated" })
                : Results.NotFound(new { error = $"Không tìm thấy menu item '{itemId}' trong menu '{menuId}'." });
        }).RequireAuthorization();

        // DELETE /api/menus/items/{itemId}: xóa 1 menu item (chặn nếu còn mục con).
        app.MapDelete("/api/menus/items/{itemId:guid}", async (Guid itemId, Guid? menuId, IMenuRepository repo, CancellationToken ct) =>
        {
            if (menuId is null || menuId == Guid.Empty)
                return Results.BadRequest(new { error = "menuId là bắt buộc." });

            bool deleted;
            try
            {
                deleted = await repo.DeleteMenuItemAsync(menuId.Value, itemId, ct);
            }
            catch (ArgumentException ex)
            {
                return Results.Conflict(new { error = ex.Message });
            }

            return deleted
                ? Results.Ok(new { itemId, status = "deleted" })
                : Results.NotFound(new { error = $"Không tìm thấy menu item '{itemId}' trong menu '{menuId}'." });
        }).RequireAuthorization();

        // DELETE /api/menus/{menuId}: xóa menu (cascade xóa items).
        app.MapDelete("/api/menus/{menuId:guid}", async (Guid menuId, IMenuRepository repo, CancellationToken ct) =>
        {
            var deleted = await repo.DeleteMenuAsync(menuId, ct);
            return deleted
                ? Results.Ok(new { menuId, status = "deleted" })
                : Results.NotFound(new { error = $"Không tìm thấy menu '{menuId}'." });
        }).RequireAuthorization();

        return app;
    }

    /// <summary>Dựng cây từ danh sách phẳng đã sắp theo hierarchy_path (parent luôn đứng trước con).</summary>
    private static List<MenuItemNode> BuildTree(IReadOnlyList<MenuItemDto> flat)
    {
        var nodes = new Dictionary<Guid, MenuItemNode>();
        var roots = new List<MenuItemNode>();

        foreach (var item in flat)
        {
            var node = new MenuItemNode
            {
                Id = item.Id,
                ParentId = item.ParentId,
                TitleLocales = ParseJson(item.TitleLocales),
                LinkType = item.LinkType,
                TargetEntryId = item.TargetEntryId,
                CustomUrl = item.CustomUrl,
                TargetBlank = item.TargetBlank,
                IconClass = item.IconClass,
                HierarchyPath = item.HierarchyPath,
                SortOrder = item.SortOrder,
                IsVisible = item.IsVisible
            };
            nodes[item.Id] = node;

            if (item.ParentId is { } pid && nodes.TryGetValue(pid, out var parent))
                parent.Children.Add(node);
            else
                roots.Add(node);
        }

        return roots;
    }

    /// <summary>Gán ResolvedUrl cho toàn bộ cây menu từ thông tin định tuyến của entry đích.</summary>
    private static void ResolveMenuUrls(IEnumerable<MenuItemNode> nodes, IReadOnlyDictionary<Guid, MenuEntryLink> links)
    {
        foreach (var node in nodes)
        {
            node.ResolvedUrl = BuildResolvedUrl(node.LinkType, node.TargetEntryId, links);
            ResolveMenuUrls(node.Children, links);
        }
    }

    /// <summary>
    /// entry -> /{route_slug}/{entry_slug}; collection -> /{route_slug}.
    /// Content type 'page' là route gốc (/), nên entry 'page' -> /{entry_slug}.
    /// </summary>
    private static string? BuildResolvedUrl(string linkType, Guid? targetEntryId, IReadOnlyDictionary<Guid, MenuEntryLink> links)
    {
        if (targetEntryId is not { } id || !links.TryGetValue(id, out var link)) return null;
        if (linkType is not ("entry" or "collection")) return null;

        var routeSlug = link.RouteSlug?.Trim();
        var entrySlug = link.EntrySlug?.Trim();
        var apiId = link.ContentTypeApiId?.Trim();

        var collectionPath = !string.IsNullOrEmpty(routeSlug)
            ? $"/{routeSlug}"
            : apiId == "page" ? "/" : string.IsNullOrEmpty(apiId) ? null : $"/{apiId}";

        if (linkType == "collection") return collectionPath;
        if (string.IsNullOrEmpty(entrySlug)) return null;
        if (string.IsNullOrEmpty(collectionPath)) return $"/{entrySlug}";
        return collectionPath == "/" ? $"/{entrySlug}" : $"{collectionPath}/{entrySlug}";
    }

    private static JsonElement ParseJson(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return JsonDocument.Parse("{}").RootElement.Clone();
        try { return JsonDocument.Parse(raw).RootElement.Clone(); }
        catch (JsonException) { return JsonDocument.Parse("{}").RootElement.Clone(); }
    }
}
