namespace AdcSmartCms.Infrastructure.Data;

/// <summary>
/// Sinh tên hiển thị từ api_id/slug/menu_code: "hero_banner"/"hero-banner" -> "Hero Banner".
/// Gom các bản sao rải rác trong seeder/generator (T41).
/// </summary>
internal static class DisplayNames
{
    public static string Of(string value)
    {
        var parts = value.Split(new[] { '_', '-' }, StringSplitOptions.RemoveEmptyEntries);
        return string.Join(' ', parts.Select(p => char.ToUpperInvariant(p[0]) + p[1..]));
    }
}
