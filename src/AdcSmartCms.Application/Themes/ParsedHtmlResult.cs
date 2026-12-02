namespace AdcSmartCms.Application.Themes;

/// <summary>Một thẻ có thuộc tính data-cms-region="...".</summary>
public sealed record ParsedRegion(
    string Name,        // giá trị data-cms-region, VD: "header"
    string Tag,         // tên thẻ HTML, VD: "header"
    int Line);          // dòng trong file nguồn (phục vụ Theme Linter sau này)

/// <summary>Một thẻ có thuộc tính data-cms-field="...".</summary>
public sealed record ParsedField(
    string FieldKey,    // giá trị data-cms-field, VD: "title"
    string? FieldType,  // giá trị data-cms-type nếu có; null nếu HTML không khai báo (KHÔNG suy đoán)
    string Tag,
    int Line,
    IReadOnlyDictionary<string, string> CmsAttributes); // toàn bộ data-cms-* trên thẻ, để không mất thông tin

/// <summary>
/// Giá trị mẫu bóc từ 1 phần tử data-cms-field (dùng để seed entry mẫu cho collection).
/// Chỉ bóc khi field nằm trong 1 khối data-cms-collection (biết thuộc collection nào).
/// </summary>
/// <param name="CollectionApiId">Giá trị data-cms-collection gần nhất (VD: "news").</param>
/// <param name="FieldKey">Giá trị data-cms-field (VD: "title").</param>
/// <param name="FieldType">Kiểu field hiệu lực (đã suy luận nếu thiếu data-cms-type).</param>
/// <param name="Value">Giá trị mẫu: text (string/rich_text), src (media), hoặc rỗng.</param>
public sealed record ParsedFieldValue(
    string CollectionApiId,
    string FieldKey,
    string FieldType,
    string Value);

public sealed record ParsedHtmlResult(
    IReadOnlyList<ParsedRegion> Regions,
    IReadOnlyList<ParsedField> Fields,
    IReadOnlyList<string> Warnings,
    IReadOnlyList<ParsedFieldValue> FieldValues);
