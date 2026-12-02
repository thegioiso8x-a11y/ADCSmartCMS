namespace AdcSmartCms.Application.Themes;

// ---------- HTML -> Liquid Converter (Bước 1.4) ----------
// Chuyển HTML tĩnh (đã gắn data-cms-*) thành Liquid Template để render động:
//  - collection_list (list_*): bọc phần tử lặp mẫu trong {% for item in entries %}...{% endfor %},
//    thay data-cms-field -> {{ item.<field> }}, data-cms-link="detail" -> URL động tới trang chi tiết.
//  - collection_detail (detail_*): thay data-cms-field -> {{ entry.<field> }}.
//  - page/layout: giữ nguyên (chỉ thay data-cms-field -> {{ <field> }} nếu có, dùng cho page data phẳng).
// Biến Liquid khớp 100% với context Frontend (page.tsx): list dùng `entries`, detail dùng `entry`.

public interface IHtmlToLiquidConverter
{
    /// <summary>
    /// Convert HTML tĩnh -> Liquid theo template_type.
    /// </summary>
    /// <param name="html">HTML gốc (raw_html).</param>
    /// <param name="templateType">'collection_list' | 'collection_detail' | 'page' | 'layout' | 'block'.</param>
    /// <param name="templateKey">template_key (VD: list_news) — dùng suy route chi tiết.</param>
    string Convert(string html, string templateType, string templateKey);
}
