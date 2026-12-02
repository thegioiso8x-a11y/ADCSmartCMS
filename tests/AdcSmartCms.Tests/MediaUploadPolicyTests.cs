using AdcSmartCms.Application.Media;
using Xunit;

namespace AdcSmartCms.Tests;

public sealed class MediaUploadPolicyTests
{
    [Theory]
    [InlineData(".jpg")]
    [InlineData(".jpeg")]
    [InlineData(".png")]
    [InlineData(".webp")]
    [InlineData(".gif")]
    [InlineData(".pdf")]
    [InlineData(".mp4")]
    [InlineData(".PNG")]
    public void IsAllowedExtension_AllowsSafeExtensions(string ext)
    {
        Assert.True(MediaUploadPolicy.IsAllowedExtension(ext));
    }

    [Theory]
    [InlineData(".exe")]
    [InlineData(".html")]
    [InlineData(".js")]
    [InlineData(".bat")]
    [InlineData(".sh")]
    [InlineData(".svg")]
    [InlineData(".php")]
    [InlineData("")]
    [InlineData(null)]
    public void IsAllowedExtension_RejectsUnsafeExtensions(string? ext)
    {
        Assert.False(MediaUploadPolicy.IsAllowedExtension(ext));
    }

    [Fact]
    public void MaxFileSizeBytes_Is20Mb()
    {
        Assert.Equal(20 * 1024 * 1024, MediaUploadPolicy.MaxFileSizeBytes);
    }

    [Theory]
    [InlineData(0, true)]
    [InlineData(1, true)]
    [InlineData(20 * 1024 * 1024, true)]
    [InlineData(20 * 1024 * 1024 + 1, false)]
    public void IsWithinSizeLimit_ChecksMaximum(long length, bool expected)
    {
        Assert.Equal(expected, MediaUploadPolicy.IsWithinSizeLimit(length));
    }
}
