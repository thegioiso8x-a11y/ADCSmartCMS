namespace AdcSmartCms.Application.Media;

/// <summary>Quy tắc kiểm tra file upload media: allowlist phần mở rộng + giới hạn dung lượng.</summary>
public static class MediaUploadPolicy
{
    /// <summary>Dung lượng tối đa cho 1 file upload (20MB).</summary>
    public const long MaxFileSizeBytes = 20 * 1024 * 1024;

    /// <summary>Các phần mở rộng được phép upload.</summary>
    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp", ".gif", ".pdf", ".mp4"
    };

    /// <summary>Chuỗi hiển thị danh sách phần mở rộng hợp lệ (dùng trong thông báo lỗi).</summary>
    public const string AllowedExtensionsDisplay = ".jpg, .jpeg, .png, .webp, .gif, .pdf, .mp4";

    /// <summary>Kiểm tra phần mở rộng (kèm dấu chấm) có nằm trong allowlist.</summary>
    public static bool IsAllowedExtension(string? extension) =>
        !string.IsNullOrWhiteSpace(extension) && AllowedExtensions.Contains(extension);

    /// <summary>Kiểm tra dung lượng file không vượt quá giới hạn.</summary>
    public static bool IsWithinSizeLimit(long length) =>
        length >= 0 && length <= MaxFileSizeBytes;
}
