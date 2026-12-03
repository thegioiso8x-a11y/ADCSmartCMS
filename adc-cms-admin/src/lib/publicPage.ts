import { normalizeSlug, parseJsonObject, type FilteredEntryItem, type ThemeTemplate } from '@/lib/publicData';
import type { PublicFormField } from '@/components/public/PublicForm';

/**
 * Helper thuần cho Public Website (tách từ app/(public)/[[...slug]]/page.tsx — T45).
 * Không gọi DB/API; chỉ biến đổi dữ liệu đã load để giữ page.tsx gọn.
 */

/** Lấy template theo key; chỉ fallback page_home/layout_master cho trang chủ. */
export function pickTemplate(
  templates: Record<string, ThemeTemplate>,
  key: string | null,
  isHome: boolean
): ThemeTemplate | null {
  if (key && templates[key]) return templates[key];
  return isHome ? templates['page_home'] ?? templates['layout_master'] ?? null : null;
}

/** Chuyển entry -> object phẳng cho Liquid (base_data + localized_data + title/slug + url). */
export function entryToLiquidData(entry: FilteredEntryItem, routePrefix = ''): Record<string, unknown> {
  // slug chuẩn: ưu tiên slug DB; nếu thiếu/có dấu -> normalizeSlug. TUYỆT ĐỐI không dùng title làm URL.
  // Dùng cùng hàm normalizeSlug với findEntryBySlug để link và lookup khớp nhau.
  const rawSlug = (entry.slug ?? '').trim();
  const slug = rawSlug ? normalizeSlug(rawSlug) : '';
  // url = /<routePrefix>/<slug> để link detail (data-cms-link="detail") trỏ đúng trang chi tiết.
  const url = routePrefix && slug ? `/${routePrefix}/${slug}` : slug ? `/${slug}` : '';
  return {
    id: entry.entryId,
    title: entry.title ?? '',
    slug,
    url,
    published_at: entry.publishedAt ?? '',
    ...parseJsonObject(entry.baseData),
    ...parseJsonObject(entry.localizedData),
  };
}

/** Quét các api_id collection được nhúng trong compiled_html: `collections.<api_id>`. */
export function extractCollectionApiIds(compiledHtml: string): string[] {
  const ids = new Set<string>();
  const re = /collections\.([a-zA-Z0-9_]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(compiledHtml)) !== null) {
    if (m[1]) ids.add(m[1]);
  }
  return Array.from(ids);
}

/** Đọc khai báo form đầu tiên trong extracted_schema của template (data-cms-form). */
export function readFormDefinition(extractedSchema?: string | null): {
  formCode: string;
  fields: PublicFormField[];
} {
  const schema = parseJsonObject(extractedSchema);
  const forms = schema.forms;
  if (!Array.isArray(forms) || forms.length === 0) return { formCode: '', fields: [] };

  const first = forms[0] as Record<string, unknown>;
  const formCode = typeof first.form_code === 'string' ? first.form_code : '';
  const rawFields = Array.isArray(first.fields) ? first.fields : [];
  const fields = rawFields
    .filter((f): f is Record<string, unknown> => Boolean(f) && typeof f === 'object')
    .map((f) => ({
      name: String(f.name ?? ''),
      label: String(f.label ?? f.name ?? ''),
      type: (f.type === 'email' || f.type === 'tel' || f.type === 'textarea' ? f.type : 'text') as
        | 'text'
        | 'email'
        | 'tel'
        | 'textarea',
      required: Boolean(f.required),
    }))
    .filter((f) => f.name.length > 0);

  return { formCode, fields };
}
