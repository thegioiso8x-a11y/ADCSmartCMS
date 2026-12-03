import publicApi, { PUBLIC_SITE_ID } from '@/lib/publicApi';

/**
 * Data loaders cho Public Website (Server-side).
 * Tất cả hàm đều "fail-soft": lỗi mạng/404 trả giá trị rỗng thay vì ném lỗi,
 * để trang public không bị trắng khi Backend chưa có dữ liệu.
 */

// ---------- Types (khớp DTO backend .NET) ----------

export interface ThemeListItem {
  id: string;
  themeCode: string;
  themeName: string;
  version: string;
  assetsBaseUrl: string;
  thumbnailUrl?: string | null;
  themeVariables: string;
  createdAt: string;
  isActive: boolean;
}

export interface ThemeTemplate {
  id: string;
  templateKey: string;
  templateType: string;
  compiledHtml: string;
  extractedSchema: string;
  updatedAt: string;
}

/** Kiểu dùng chung: xem lib/types.ts (hợp nhất T36). */
export type { MenuItemNode, MenuTreeResponse as MenuTreeResult, FilteredEntry as FilteredEntryItem } from '@/lib/types';
export type { FilterEntriesResponse } from '@/lib/types';

type FilteredEntryItem = import('@/lib/types').FilteredEntry;
type FilterEntriesResponse = import('@/lib/types').FilterEntriesResponse;
type MenuTreeResult = import('@/lib/types').MenuTreeResponse;

export interface EntryBlock {
  id: string;
  entryId: string;
  locale: string;
  zoneKey: string;
  componentTypeId: string;
  blockData: string;
  sortOrder: number;
  isVisible: boolean;
}

// ---------- Helpers ----------

/**
 * Chuẩn hóa slug về ASCII gạch nối (bỏ dấu tiếng Việt, lowercase).
 * Dùng CHUNG cho cả link sinh ra (entry.url) và lookup detail để 2 phía so sánh nhất quán.
 */
export function normalizeSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // bỏ dấu thanh
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Parse an toàn chuỗi JSON object -> Record (dùng chung lib/json). */
export { parseJsonObject } from '@/lib/json';

/** Header chống cache cho mọi request public (tránh Next.js/axios trả dữ liệu cũ khi đổi URL). */
const NO_CACHE_HEADERS = { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } as const;

/** Lấy theme đang kích hoạt (isActive === true) của site; fallback theme mới nhất nếu không có cờ. */
export async function getActiveTheme(siteId: string = PUBLIC_SITE_ID): Promise<ThemeListItem | null> {
  try {
    const res = await publicApi.get<ThemeListItem[]>('/api/themes', {
      params: { siteId },
      headers: NO_CACHE_HEADERS,
    });
    const themes = Array.isArray(res.data) ? res.data : [];
    if (themes.length === 0) return null;
    // Ưu tiên theme có isActive === true; nếu không có thì lấy theme mới nhất (phần tử đầu).
    return themes.find((t) => t.isActive === true) ?? themes[0];
  } catch {
    return null;
  }
}

/** Lấy theme đang kích hoạt + map templateKey -> template (chỉ template của theme active). */
export async function loadActiveTheme(): Promise<{
  theme: ThemeListItem | null;
  templates: Record<string, ThemeTemplate>;
}> {
  try {
    const theme = await getActiveTheme(PUBLIC_SITE_ID);
    if (!theme) return { theme: null, templates: {} };

    const tplRes = await publicApi.get<ThemeTemplate[]>(`/api/themes/${theme.id}/templates`, {
      headers: NO_CACHE_HEADERS,
    });
    const list = Array.isArray(tplRes.data) ? tplRes.data : [];
    const templates: Record<string, ThemeTemplate> = {};
    for (const t of list) templates[t.templateKey] = t;
    return { theme, templates };
  } catch {
    return { theme: null, templates: {} };
  }
}

/** Một content type (khớp DTO backend GET /api/content-types) — hợp nhất vào lib/types.ts. */
export type { ContentType as ContentTypeItem } from '@/lib/types';

type ContentTypeItem = import('@/lib/types').ContentType;

/**
 * Lấy map route_slug (alias SEO) -> api_id từ danh sách content type của site.
 * VD: { 'tin-tuc': 'news', 'dich-vu': 'service' }.
 * Dùng để resolve route theo alias trước khi dò template (list_news/detail_news).
 */
export async function loadRouteSlugMap(siteId: string = PUBLIC_SITE_ID): Promise<Record<string, string>> {
  try {
    const res = await publicApi.get<ContentTypeItem[]>('/api/content-types', {
      params: { siteId },
      headers: NO_CACHE_HEADERS,
    });
    const list = Array.isArray(res.data) ? res.data : [];
    const map: Record<string, string> = {};
    for (const ct of list) {
      if (ct.routeSlug && ct.apiId) map[ct.routeSlug.toLowerCase()] = ct.apiId;
    }
    return map;
  } catch {
    return {};
  }
}

/** Lấy cây menu theo menuCode (mặc định 'primary_menu'). */
export async function loadMenu(menuCode = 'primary_menu'): Promise<MenuTreeResult | null> {
  try {
    const res = await publicApi.get<MenuTreeResult>('/api/menus', {
      params: { siteId: PUBLIC_SITE_ID, menuCode },
      headers: NO_CACHE_HEADERS,
    });
    return res.data ?? null;
  } catch {
    return null;
  }
}

/** Lấy danh sách entry theo content type (null = tất cả). */
export async function loadEntries(
  contentTypeApiId: string | null,
  pageIndex = 1,
  pageSize = 20,
  keyword?: string
): Promise<FilterEntriesResponse> {
  try {
    const res = await publicApi.get<FilterEntriesResponse>('/api/entries/filter', {
      params: {
        siteId: PUBLIC_SITE_ID,
        contentTypeApiId: contentTypeApiId || undefined,
        keyword: keyword || undefined,
        pageIndex,
        pageSize,
      },
      headers: NO_CACHE_HEADERS,
    });
    return { items: res.data?.items ?? [], facets: res.data?.facets ?? [] };
  } catch {
    return { items: [], facets: [] };
  }
}

/** Lấy danh sách block của 1 entry theo locale. */
export async function loadEntryBlocks(entryId: string, locale = 'vi'): Promise<EntryBlock[]> {
  try {
    const res = await publicApi.get<EntryBlock[]>(`/api/entries/${entryId}/blocks`, {
      params: { locale },
      headers: NO_CACHE_HEADERS,
    });
    return Array.isArray(res.data) ? res.data : [];
  } catch {
    return [];
  }
}

/**
 * Tìm entry published theo slug trong 1 content type (dùng cho route detail).
 * Gọi endpoint by-slug (không phụ thuộc phân trang 100 bản ghi của /filter);
 * slug được chuẩn hóa giống phía sinh link nên slug DB có dấu vẫn mở được.
 */
export async function findEntryBySlug(
  contentTypeApiId: string,
  slug: string
): Promise<FilteredEntryItem | null> {
  const normalized = normalizeSlug(slug);
  if (!normalized) return null;

  try {
    const res = await publicApi.get<{
      entryId: string;
      title?: string | null;
      slug?: string | null;
      baseData?: string | null;
      localizedData?: string | null;
      seoMeta?: string | null;
      publishedAt?: string | null;
      status?: string | null;
    }>('/api/entries/by-slug', {
      params: { siteId: PUBLIC_SITE_ID, contentTypeApiId, slug: normalized, locale: 'vi' },
      headers: NO_CACHE_HEADERS,
    });

    const d = res.data;
    if (!d?.entryId) return null;
    return {
      totalRecords: 1,
      entryId: d.entryId,
      title: d.title ?? null,
      slug: d.slug ?? null,
      baseData: d.baseData ?? null,
      localizedData: d.localizedData ?? null,
      seoMeta: d.seoMeta ?? null,
      publishedAt: d.publishedAt ?? null,
      dynamicSortValue: null,
    };
  } catch {
    return null;
  }
}
