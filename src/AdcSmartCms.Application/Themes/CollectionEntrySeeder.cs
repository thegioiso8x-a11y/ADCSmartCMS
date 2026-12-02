namespace AdcSmartCms.Application.Themes;

// ---------- Collection Entry Seeder (Bước 1.5 mở rộng) ----------
// Seed bản ghi mẫu (published) cho các content type kind='collection' (news/service/product...)
// từ giá trị mẫu bóc trong list-*.html / detail-*.html (ParsedFieldValue).
// Idempotent: chỉ seed khi collection đó CHƯA có entry nào (site_id, content_type_id).

/// <summary>Kết quả seed entry mẫu cho collection.</summary>
/// <param name="CollectionsSeeded">Số collection được seed (tạo ít nhất 1 entry).</param>
/// <param name="CollectionsSkipped">Số collection đã có entry sẵn (bỏ qua).</param>
/// <param name="EntriesCreated">Tổng số entry mẫu đã tạo.</param>
/// <param name="Warnings">Cảnh báo (collection không có field giá trị, lỗi insert...).</param>
public sealed record CollectionSeedResult(
    int CollectionsSeeded,
    int CollectionsSkipped,
    int EntriesCreated,
    IReadOnlyList<string> Warnings);

public interface ICollectionEntrySeeder
{
    /// <summary>
    /// Seed entry mẫu cho mọi collection của theme (dựa trên extracted_schema của các template).
    /// Trả null nếu theme không tồn tại.
    /// </summary>
    Task<CollectionSeedResult?> SeedFromThemeAsync(Guid themeId, Guid siteId, CancellationToken ct);
}
