using System.Data;
using System.Data.Common;
using System.Text.Json;
using AdcSmartCms.Application.Themes;
using Dapper;

namespace AdcSmartCms.Infrastructure.Data;

/// <summary>
/// Seed entry mẫu (published) cho content type kind='collection' từ giá trị mẫu bóc trong HTML.
/// Nguồn: cms_theme_templates.extracted_schema (ParsedHtmlResult.FieldValues).
/// Idempotent: chỉ seed khi collection CHƯA có entry nào (site_id, content_type_id).
/// Dapper: Anonymous Object thuần (KHÔNG DbString/DynamicParameters cho cột nullable).
/// </summary>
public sealed class CollectionEntrySeeder : ICollectionEntrySeeder
{
    private const string ThemeExistsSql = "SELECT COUNT(1) FROM dbo.cms_themes WHERE id = @ThemeId;";

    private const string SelectTemplatesSql = """
        SELECT template_key AS TemplateKey, extracted_schema AS ExtractedSchema
        FROM dbo.cms_theme_templates
        WHERE theme_id = @ThemeId
        ORDER BY template_key;
        """;

    private const string FindContentTypeSql = """
        SELECT id FROM dbo.cms_content_types
        WHERE ((@SiteId IS NULL AND site_id IS NULL) OR site_id = @SiteId)
          AND api_id = @ApiId AND kind = 'collection';
        """;

    private const string CollectionHasEntrySql = """
        SELECT COUNT(1) FROM dbo.cms_entries
        WHERE site_id = @SiteId AND content_type_id = @ContentTypeId;
        """;

    private const string InsertEntrySql = """
        INSERT INTO dbo.cms_entries (site_id, content_type_id, status, base_data, published_at)
        OUTPUT INSERTED.id
        VALUES (@SiteId, @ContentTypeId, 'published', @BaseData, SYSDATETIMEOFFSET());
        """;

    private const string InsertLocaleSql = """
        INSERT INTO dbo.cms_entry_locales (site_id, entry_id, locale, title, slug, localized_data)
        VALUES (@SiteId, @EntryId, 'vi', @Title, @Slug, @LocalizedData);
        """;

    private const string SyncIndexesSql = "EXEC dbo.usp_cms_sync_entry_indexes @entry_id = @EntryId;";

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly IDbConnectionFactory _factory;

    public CollectionEntrySeeder(IDbConnectionFactory factory) => _factory = factory;

    public async Task<CollectionSeedResult?> SeedFromThemeAsync(Guid themeId, Guid siteId, CancellationToken ct)
    {
        using var conn = _factory.CreateConnection();
        if (conn is DbConnection db) await db.OpenAsync(ct); else conn.Open();

        var exists = await conn.ExecuteScalarAsync<int>(new CommandDefinition(
            ThemeExistsSql, new { ThemeId = themeId }, cancellationToken: ct));
        if (exists == 0) return null;

        var templates = (await conn.QueryAsync<(string TemplateKey, string ExtractedSchema)>(
            new CommandDefinition(SelectTemplatesSql, new { ThemeId = themeId }, cancellationToken: ct))).ToList();

        // Gom giá trị mẫu theo collection: collection -> (fieldKey -> value). Giữ lần xuất hiện đầu tiên.
        var byCollection = new Dictionary<string, Dictionary<string, string>>(StringComparer.Ordinal);
        foreach (var (_, schemaJson) in templates)
        {
            ParsedHtmlResult? parsed;
            try
            {
                parsed = JsonSerializer.Deserialize<ParsedHtmlResult>(schemaJson, JsonOptions);
            }
            catch (JsonException)
            {
                continue;
            }
            if (parsed?.FieldValues is null) continue;

            foreach (var fv in parsed.FieldValues)
            {
                if (string.IsNullOrWhiteSpace(fv.CollectionApiId) || string.IsNullOrWhiteSpace(fv.FieldKey)) continue;
                if (!byCollection.TryGetValue(fv.CollectionApiId, out var fields))
                {
                    fields = new Dictionary<string, string>(StringComparer.Ordinal);
                    byCollection[fv.CollectionApiId] = fields;
                }
                if (!fields.ContainsKey(fv.FieldKey)) fields[fv.FieldKey] = fv.Value;
            }
        }

        int collectionsSeeded = 0, collectionsSkipped = 0, entriesCreated = 0;
        var warnings = new List<string>();

        foreach (var (collectionApiId, fields) in byCollection)
        {
            var contentTypeId = await conn.ExecuteScalarAsync<Guid?>(new CommandDefinition(
                FindContentTypeSql, new { SiteId = siteId, ApiId = Ansi(collectionApiId, 100) }, cancellationToken: ct));
            if (contentTypeId is null)
            {
                warnings.Add($"Collection '{collectionApiId}': không tìm thấy content type kind='collection'. Bỏ qua.");
                continue;
            }

            var hasEntry = await conn.ExecuteScalarAsync<int>(new CommandDefinition(
                CollectionHasEntrySql, new { SiteId = siteId, ContentTypeId = contentTypeId.Value }, cancellationToken: ct));
            if (hasEntry > 0)
            {
                collectionsSkipped++;
                continue;
            }

            // Tách title/slug khỏi base_data; còn lại đưa vào base_data (JSON object).
            fields.TryGetValue("title", out var title);
            fields.TryGetValue("slug", out var slug);
            var baseData = BuildBaseData(fields);
            var resolvedTitle = string.IsNullOrWhiteSpace(title) ? DisplayNameOf(collectionApiId) : title;
            var resolvedSlug = string.IsNullOrWhiteSpace(slug) ? Slugify(resolvedTitle) : Slugify(slug);

            using var tx = conn.BeginTransaction();
            try
            {
                var entryId = await conn.ExecuteScalarAsync<Guid>(new CommandDefinition(InsertEntrySql, new
                {
                    SiteId = siteId,
                    ContentTypeId = contentTypeId.Value,
                    BaseData = baseData
                }, tx, cancellationToken: ct));

                await conn.ExecuteAsync(new CommandDefinition(InsertLocaleSql, new
                {
                    SiteId = siteId,
                    EntryId = entryId,
                    Title = resolvedTitle,          // NVARCHAR(500)
                    Slug = Ansi(resolvedSlug, 500), // VARCHAR(500)
                    LocalizedData = "{}"
                }, tx, cancellationToken: ct));

                await conn.ExecuteAsync(new CommandDefinition(SyncIndexesSql, new { EntryId = entryId }, tx, cancellationToken: ct));

                tx.Commit();
                entriesCreated++;
                collectionsSeeded++;
            }
            catch (Exception ex)
            {
                // using tx => rollback khi Dispose. 1 collection lỗi không chặn các collection khác.
                warnings.Add($"Collection '{collectionApiId}': seed entry lỗi ({ex.Message}). Bỏ qua.");
            }
        }

        return new CollectionSeedResult(collectionsSeeded, collectionsSkipped, entriesCreated, warnings);
    }

    /// <summary>Dựng base_data JSON object từ các field mẫu (bỏ title/slug vì đã lưu ở cms_entry_locales).</summary>
    private static string BuildBaseData(Dictionary<string, string> fields)
    {
        var obj = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var (k, v) in fields)
        {
            if (k is "title" or "slug") continue;
            obj[k] = v;
        }
        return JsonSerializer.Serialize(obj, JsonOptions);
    }

    /// <summary>"Tin Tức" -> "tin-tuc". Bỏ dấu tiếng Việt (đ/Đ + dấu thanh) để slug ASCII sạch.</summary>
    private static string Slugify(string input)
    {
        // Bỏ dấu tiếng Việt: đ/Đ -> d/D, rồi tách dấu thanh (FormD) và loại bỏ NonSpacingMark.
        var noDiacritics = input.Replace('đ', 'd').Replace('Đ', 'D').Normalize(System.Text.NormalizationForm.FormD);
        var sb = new System.Text.StringBuilder(noDiacritics.Length);
        var lastDash = false;
        foreach (var ch in noDiacritics)
        {
            if (System.Globalization.CharUnicodeInfo.GetUnicodeCategory(ch) == System.Globalization.UnicodeCategory.NonSpacingMark)
                continue; // bỏ dấu thanh
            var lower = char.ToLowerInvariant(ch);
            if (lower is >= 'a' and <= 'z' or >= '0' and <= '9')
            {
                sb.Append(lower);
                lastDash = false;
            }
            else if (!lastDash && sb.Length > 0)
            {
                sb.Append('-');
                lastDash = true;
            }
        }
        var result = sb.ToString().Trim('-');
        return result.Length == 0 ? "entry" : result;
    }

    /// <summary>"news" -> "News".</summary>
    private static string DisplayNameOf(string apiId)
    {
        var parts = apiId.Split('_', StringSplitOptions.RemoveEmptyEntries);
        return string.Join(' ', parts.Select(p => char.ToUpperInvariant(p[0]) + p[1..]));
    }

    private static DbString Ansi(string value, int length) =>
        new() { Value = value, IsAnsi = true, Length = length };
}
