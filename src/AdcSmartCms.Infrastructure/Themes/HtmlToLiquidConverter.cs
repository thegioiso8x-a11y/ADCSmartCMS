using AdcSmartCms.Application.Themes;
using HtmlAgilityPack;

namespace AdcSmartCms.Infrastructure.Themes;

/// <summary>
/// Convert HTML tĩnh (data-cms-*) -> Liquid Template.
/// Dùng placeholder an toàn (__LIQ_n__) khi thao tác qua HtmlAgilityPack để tránh escape ký tự {{ }},
/// rồi thay placeholder bằng biểu thức Liquid thật sau khi serialize.
/// Biến khớp Frontend: list -> `entries` (mỗi phần tử `item`), detail -> `entry`.
/// </summary>
public sealed class HtmlToLiquidConverter : IHtmlToLiquidConverter
{
    private const string FieldAttr = "data-cms-field";
    private const string LinkAttr = "data-cms-link";
    private const string CollectionAttr = "data-cms-collection";
    private const string RepeaterAttr = "data-cms-repeater";
    private const string BlockAttr = "data-cms-block";

    public string Convert(string html, string templateType, string templateKey)
    {
        if (string.IsNullOrWhiteSpace(html)) return html;

        var doc = new HtmlDocument();
        doc.LoadHtml(html);

        // Placeholder -> biểu thức Liquid thật (điền trong quá trình xử lý).
        var placeholders = new Dictionary<string, string>(StringComparer.Ordinal);
        var counter = 0;
        string Ph(string liquidExpr)
        {
            var key = $"__LIQ_{counter++}__";
            placeholders[key] = liquidExpr;
            return key;
        }

        if (templateType == "collection_list")
        {
            ConvertList(doc, templateKey, Ph);
        }
        else if (templateType == "collection_detail")
        {
            ConvertDetail(doc, Ph);
        }
        else
        {
            // page/layout/block: xử lý 3 ngữ cảnh lồng nhau (block / collection / entry phẳng).
            ConvertPage(doc, Ph);
        }

        var output = doc.DocumentNode.OuterHtml;
        foreach (var (key, expr) in placeholders)
            output = output.Replace(key, expr);

        return output;
    }

    // ---------- collection_list ----------

    private static void ConvertList(HtmlDocument doc, string templateKey, Func<string, string> ph)
    {
        // Tìm khối collection/repeater đầu tiên (chứa phần tử lặp mẫu).
        var container = doc.DocumentNode.SelectSingleNode($"//*[@{CollectionAttr} or @{RepeaterAttr}]");
        if (container is null)
        {
            // Không có collection -> coi như detail phẳng (an toàn).
            ConvertFlat(doc, ph);
            return;
        }

        // Phần tử lặp mẫu = con trực tiếp đầu tiên có chứa data-cms-field (hoặc chính container nếu nó là field).
        var templateItem = FindRepeatItem(container);
        if (templateItem is null)
        {
            ConvertFlat(doc, ph);
            return;
        }

        // Thay field/link bên trong phần tử mẫu -> item.<field>.
        RewriteFields(templateItem, "item", ph);

        var parent = templateItem.ParentNode;
        if (parent is null)
        {
            // Không có parent (hiếm) -> không thể bọc for; giữ nguyên item đã rewrite.
            return;
        }

        // Xóa các phần tử lặp mẫu thừa (giữ lại đúng 1 để bọc for).
        var siblings = parent.ChildNodes
            .Where(n => n.NodeType == HtmlNodeType.Element && n.Name == templateItem.Name)
            .ToList();
        foreach (var sib in siblings)
        {
            if (!ReferenceEquals(sib, templateItem))
                sib.Remove();
        }

        // Bọc phần tử mẫu trong {% for item in entries %} ... {% endfor %}.
        var forOpen = ph("{% for item in entries %}");
        var forClose = ph("{% endfor %}");
        var openNode = HtmlTextNode.CreateNode(forOpen);
        var closeNode = HtmlTextNode.CreateNode(forClose);
        parent.InsertBefore(openNode, templateItem);
        parent.InsertAfter(closeNode, templateItem);
    }

    /// <summary>Tìm phần tử con lặp mẫu: con trực tiếp đầu tiên chứa data-cms-field (đệ quy 1 cấp).</summary>
    private static HtmlNode? FindRepeatItem(HtmlNode container)
    {
        // Nếu chính container có data-cms-field -> container là item.
        if (container.Attributes.Contains(FieldAttr)) return container;

        foreach (var child in container.ChildNodes)
        {
            if (child.NodeType != HtmlNodeType.Element) continue;
            if (child.Attributes.Contains(FieldAttr) || child.SelectSingleNode($".//*[@{FieldAttr}]") is not null)
                return child;
        }
        // Fallback: con element đầu tiên.
        return container.ChildNodes.FirstOrDefault(n => n.NodeType == HtmlNodeType.Element);
    }

    // ---------- collection_detail ----------

    private static void ConvertDetail(HtmlDocument doc, Func<string, string> ph)
    {
        var container = doc.DocumentNode.SelectSingleNode($"//*[@{CollectionAttr}]") ?? doc.DocumentNode;
        RewriteFields(container, "entry", ph);
    }

    // ---------- page/layout/block ----------

    /// <summary>
    /// Xử lý template page_*: 3 ngữ cảnh lồng nhau.
    ///  1) Trong &lt;section data-cms-block="K"&gt;: data-cms-field="f" -> {{ blocks.K.f }}.
    ///  2) Trong &lt;... data-cms-collection="A"&gt;: phần tử lặp mẫu -> {% for item in collections.A %}...{% endfor %},
    ///     data-cms-field="f" -> {{ item.f }}, data-cms-link="detail" -> {{ item.url }}.
    ///  3) Ngoài cùng: data-cms-field="f" -> {{ entry.f }}.
    /// </summary>
    private static void ConvertPage(HtmlDocument doc, Func<string, string> ph)
    {
        // 1) Collection nhúng TRƯỚC (có thể nằm trong block): bọc for + item.*, xóa attr field.
        var collectionNodes = doc.DocumentNode.SelectNodes($"//*[@{CollectionAttr}]") ?? new HtmlNodeCollection(null);
        foreach (var collNode in collectionNodes)
        {
            var apiId = collNode.GetAttributeValue(CollectionAttr, string.Empty).Trim();
            if (apiId.Length == 0) continue;
            WrapCollectionLoop(collNode, apiId, ph);
        }

        // 2) Block: field còn lại trong <section data-cms-block="K"> -> blocks.K.f.
        var blockNodes = doc.DocumentNode.SelectNodes($"//*[@{BlockAttr}]") ?? new HtmlNodeCollection(null);
        foreach (var blockNode in blockNodes)
        {
            var blockKey = blockNode.GetAttributeValue(BlockAttr, string.Empty).Trim();
            if (blockKey.Length == 0) continue;
            RewriteFields(blockNode, $"blocks.{blockKey}", ph);
        }

        // 3) Còn lại (ngoài block/collection): data-cms-field -> {{ entry.f }}.
        RewriteFields(doc.DocumentNode, "entry", ph);
    }

    /// <summary>
    /// Bọc phần tử lặp mẫu trong khối collection thành {% for item in collections.<apiId> %}...{% endfor %},
    /// thay field/link bên trong -> item.*, xóa các card mẫu tĩnh thừa.
    /// </summary>
    private static void WrapCollectionLoop(HtmlNode collNode, string apiId, Func<string, string> ph)
    {
        var templateItem = FindRepeatItem(collNode);
        if (templateItem is null) return;

        // Thay field/link bên trong phần tử mẫu -> item.*.
        RewriteFields(templateItem, "item", ph);

        var parent = templateItem.ParentNode;
        if (parent is null) return;

        // Xóa các phần tử lặp mẫu thừa (giữ lại đúng 1 để bọc for).
        var siblings = parent.ChildNodes
            .Where(n => n.NodeType == HtmlNodeType.Element && n.Name == templateItem.Name)
            .ToList();
        foreach (var sib in siblings)
        {
            if (!ReferenceEquals(sib, templateItem))
                sib.Remove();
        }

        // Bọc {% for item in collections.<apiId> %} ... {% endfor %}.
        var forOpen = ph($"{{% for item in collections.{apiId} %}}");
        var forClose = ph("{% endfor %}");
        parent.InsertBefore(HtmlTextNode.CreateNode(forOpen), templateItem);
        parent.InsertAfter(HtmlTextNode.CreateNode(forClose), templateItem);
    }

    // ---------- fallback flat (list/detail không có collection) ----------

    private static void ConvertFlat(HtmlDocument doc, Func<string, string> ph)
    {
        RewriteFields(doc.DocumentNode, "entry", ph);
    }

    // ---------- Shared: thay data-cms-field / data-cms-link ----------

    /// <summary>
    /// Thay mọi node có data-cms-field -> biến Liquid {{ scope.field }} (text hoặc src attr theo tag),
    /// và data-cms-link="detail" -> href động tới trang chi tiết.
    /// </summary>
    private static void RewriteFields(HtmlNode root, string scope, Func<string, string> ph)
    {
        // data-cms-link="detail": href -> /{{ item.slug }} (list) hoặc /{{ entry.slug }} (detail).
        var linkNodes = root.SelectNodes($".//*[@{LinkAttr}]") ?? new HtmlNodeCollection(null);
        foreach (var ln in linkNodes)
        {
            var linkType = ln.GetAttributeValue(LinkAttr, string.Empty).Trim().ToLowerInvariant();
            if (linkType == "detail")
            {
                // Dùng item.url / entry.url (frontend cung cấp = /<routePrefix>/<slug>) để trỏ đúng trang chi tiết.
                ln.SetAttributeValue("href", ph($"{{{{ {scope}.url }}}}"));
                ln.Attributes.Remove(LinkAttr);
            }
        }

        // data-cms-field: thay nội dung theo tag.
        var fieldNodes = root.SelectNodes($".//*[@{FieldAttr}]") ?? new HtmlNodeCollection(null);
        foreach (var fn in fieldNodes)
        {
            var key = fn.GetAttributeValue(FieldAttr, string.Empty).Trim();
            if (key.Length == 0) continue;
            var expr = ph($"{{{{ {scope}.{key} }}}}");

            var tag = fn.Name.ToLowerInvariant();
            if (tag is "img" or "source" or "video")
            {
                fn.SetAttributeValue("src", expr);
            }
            else if (tag == "a")
            {
                // <a data-cms-field="title">: href PHẢI trỏ tới trang chi tiết ({{ scope.url }}),
                // KHÔNG dùng {{ scope.title }} làm URL. Nội dung text giữ {{ scope.field }}.
                // Chỉ áp dụng khi scope là item/entry (có .url); scope khác (blocks.K) giữ href = field.
                if (scope == "item" || scope == "entry")
                {
                    fn.SetAttributeValue("href", ph($"{{{{ {scope}.url }}}}"));
                    fn.RemoveAllChildren();
                    fn.AppendChild(HtmlTextNode.CreateNode(expr));
                }
                else
                {
                    fn.SetAttributeValue("href", expr);
                }
            }
            else if (tag is "input" or "textarea")
            {
                fn.SetAttributeValue("value", expr);
            }
            else
            {
                // Thay toàn bộ nội dung bằng biểu thức Liquid.
                fn.RemoveAllChildren();
                fn.AppendChild(HtmlTextNode.CreateNode(expr));
            }
            fn.Attributes.Remove(FieldAttr);
        }
    }
}
