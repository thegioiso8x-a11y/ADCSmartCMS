import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { renderLiquid } from '@/lib/liquid';
import { transformHtml } from '@/lib/transformHtml';
import { injectThemeMenus } from '@/lib/themeMenu';
import { resolveTemplateKey, composeWithLayout } from '@/lib/themeRouting';
import {
  loadActiveTheme,
  loadMenu,
  loadEntries,
  loadEntryBlocks,
  findEntryBySlug,
  loadRouteSlugMap,
  parseJsonObject,
  type FilteredEntryItem,
  type MenuTreeResult,
  type ThemeTemplate,
} from '@/lib/publicData';
import {
  pickTemplate,
  entryToLiquidData,
  extractCollectionApiIds,
  readFormDefinition,
} from '@/lib/publicPage';
import PublicMenu from '@/components/public/PublicMenu';
import PublicForm, { type PublicFormField } from '@/components/public/PublicForm';

/**
 * Public Website - Dynamic Route (Generic Theme Renderer)
 * -------------------------------------------------------
 * Bắt mọi đường dẫn: /, /tin-tuc, /tin-tuc/[slug], /dich-vu, ...
 * Render Liquid Template (cms_theme_templates) với dữ liệu từ Backend.
 *
 * Hoạt động TỔNG QUÁT với mọi theme import vào hệ thống:
 *  - Dò templateKey theo slug (page_/list_/detail_, chuẩn hóa '-'/'_' + số ít/số nhiều).
 *  - Trang con: ghép ruột <main> vào layout_master (giữ head/CSS/header/footer).
 *  - Inject menu đa cấp cho MỌI <ul data-cms-menu="..."> (fallback giữ menu mẫu của theme).
 *  - Rewrite link .html -> route nội bộ (tổng quát).
 */

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug?: string[] }>;
}

/** Sinh metadata SEO từ dữ liệu entry (nếu có). */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug = [] } = await params;

  // Chi tiết: slug có >= 2 segment -> segment cuối là slug bài viết.
  if (slug.length >= 2) {
    const routeSlugMap = await loadRouteSlugMap();
    const rawFirst = (slug[0] ?? '').toLowerCase();
    const contentTypeApiId = routeSlugMap[rawFirst] ?? slug[0];
    const entry = await findEntryBySlug(contentTypeApiId, slug[slug.length - 1]);
    if (entry) {
      const seo = parseJsonObject(entry.seoMeta);
      const title = (seo.meta_title as string) || entry.title || 'ADC Smart CMS';
      const description = (seo.meta_description as string) || '';
      return { title, description };
    }
  }

  return { title: 'ADC Smart CMS' };
}

export default async function PublicPage({ params }: PageProps) {
  const { slug = [] } = await params;
  // 1) Theme + templates + menu (song song, 2 request theme/template gộp trong loadActiveTheme).
  const [{ theme, templates }, menu, routeSlugMap] = await Promise.all([
    loadActiveTheme(),
    loadMenu('primary_menu'),
    loadRouteSlugMap(),
  ]);

  // loadActiveTheme chỉ trả template của theme đang active -> dùng trực tiếp làm activeTemplates.
  const activeTemplates: Record<string, ThemeTemplate> = templates;

  const templateKey = resolveTemplateKey(slug, activeTemplates, routeSlugMap);
  const isHome = slug.length === 0;
  const template = pickTemplate(activeTemplates, templateKey, isHome);

  // Route không khớp template nào (không còn fallback page_home) => 404 thật.
  if (!template && !isHome) notFound();

  const assetsBaseUrl = theme?.assetsBaseUrl ?? '';

  const isDetail = slug.length >= 2;
  const isList = slug.length === 1;

  // Resolve content type api_id từ segment đầu (hỗ trợ alias route_slug: 'tin-tuc' -> 'news').
  const rawFirst = (slug[0] ?? '').toLowerCase();
  const contentTypeApiId = routeSlugMap[rawFirst] ?? slug[0] ?? '';

  // 2) Chuẩn bị dữ liệu theo loại trang (tổng quát, không hardcode content type).
  let pageData: Record<string, unknown> = {};
  let formFields: PublicFormField[] = [];
  let formCode = '';

  // Template page_* (page_home, page_gioi_thieu, page_lien_he...): render blocks + collections nhúng.
  const isPageTemplate = Boolean(template && (template.templateType === 'page' || template.templateKey.startsWith('page_')));

  if (isPageTemplate && template) {
    // Tìm entry 'page' tương ứng: trang chủ suy slug từ templateKey (page_home -> 'home'),
    // trang khác dùng segment URL (page_gioi_thieu -> gioi-thieu). Không lấy "entry mới nhất"
    // của mọi content type để tránh đọc nhầm entry collection (news/service...).
    const templateSlug = template.templateKey.startsWith('page_')
      ? template.templateKey.slice('page_'.length).replace(/_/g, '-').toLowerCase()
      : '';
    const pageSlug = slug[slug.length - 1] || templateSlug;
    const pageEntry: FilteredEntryItem | null = pageSlug ? await findEntryBySlug('page', pageSlug) : null;

    // Map blocks: Record<zone_key, Record<string, unknown>> (merge fallback vào entry).
    const blocksMap: Record<string, Record<string, unknown>> = {};
    let entryData: Record<string, unknown> = pageEntry ? entryToLiquidData(pageEntry) : {};
    if (pageEntry) {
      const rawBlocks = await loadEntryBlocks(pageEntry.entryId);
      for (const b of rawBlocks) {
        if (!b.isVisible) continue;
        blocksMap[b.zoneKey] = { zone_key: b.zoneKey, sort_order: b.sortOrder, ...parseJsonObject(b.blockData) };
      }
      // Merge fallback: field phẳng của entry (nếu template dùng {{ entry.f }} ngoài block).
      entryData = { ...entryData, ...blocksMap };
    }

    // Quét collections.<api_id> trong compiled_html -> load entries cho từng collection.
    const collectionApiIds = extractCollectionApiIds(template.compiledHtml);
    const collections: Record<string, Record<string, unknown>[]> = {};
    await Promise.all(
      collectionApiIds.map(async (apiId) => {
        const { items } = await loadEntries(apiId, 1, 50);
        // routePrefix = route_slug của content type (nếu có) để link detail đúng.
        const routePrefix = Object.entries(routeSlugMap).find(([, v]) => v === apiId)?.[0] ?? apiId;
        collections[apiId] = items.map((e) => entryToLiquidData(e, routePrefix));
      })
    );

    pageData = {
      page_title: pageEntry?.title ?? (isHome ? 'Trang chủ' : slug.join(' / ')),
      entry: entryData,
      blocks: blocksMap,
      collections,
    };
  } else if (isHome) {
    // Trang chủ (fallback khi không có template page): chỉ lấy entry content type 'page'.
    const { items } = await loadEntries('page', 1, 1);
    const firstEntry = items[0];
    let blocks: Record<string, unknown>[] = [];
    if (firstEntry) {
      const rawBlocks = await loadEntryBlocks(firstEntry.entryId);
      blocks = rawBlocks
        .filter((b) => b.isVisible)
        .map((b) => ({ zone_key: b.zoneKey, sort_order: b.sortOrder, ...parseJsonObject(b.blockData) }));
    }
    pageData = {
      page_title: 'Trang chủ',
      blocks,
    };
  } else if (isList) {
    // Danh sách: dùng content type api_id (đã resolve alias route_slug).
    const { items } = await loadEntries(contentTypeApiId, 1, 20);
    // routePrefix = segment URL gốc (VD 'tin-tuc') để link detail trỏ đúng /tin-tuc/<slug>.
    const routePrefix = slug[0] ?? contentTypeApiId;
    pageData = {
      page_title: contentTypeApiId,
      total: items.length > 0 ? items[0].totalRecords : 0,
      entries: items.map((e) => entryToLiquidData(e, routePrefix)),
    };
  } else if (isDetail) {
    // Chi tiết: content type api_id (đã resolve alias), segment cuối = slug bài viết.
    const entry = await findEntryBySlug(contentTypeApiId, slug[slug.length - 1]);
    // Slug không tồn tại trong content type => 404 thật (không render trang rỗng).
    if (!entry) notFound();

    // routePrefix = segment URL gốc để entry.url trỏ đúng /<route-prefix>/<slug>.
    const routePrefix = slug[0] ?? contentTypeApiId;
    pageData = {
      page_title: entry.title ?? 'Không tìm thấy bài viết',
      entry: entryToLiquidData(entry, routePrefix),
    };
  } else {
    pageData = { page_title: slug.join(' / ') };
  }
  // 3) Form liên hệ (nếu template khai báo data-cms-form trong extracted_schema).
  if (template) {
    const form = readFormDefinition(template.extractedSchema);
    formCode = form.formCode;
    formFields = form.fields;
  }

  // 4) Render Liquid.
  const liquidData: Record<string, unknown> = {
    ...pageData,
    menu: menu?.items ?? [],
    menu_name: menu?.menu?.menuName ?? '',
    site_id: process.env.NEXT_PUBLIC_SITE_ID || '',
    current_path: `/${slug.join('/')}`,
  };

  let rawHtml = template ? await renderLiquid(template.compiledHtml, liquidData) : '';

  // 5) Ghép ruột <main> của template (page_home/page_*/list_*/detail_*) vào layout_master
  //    để LUÔN giữ <head> (CSS/JS), :root variables, <header> và <footer> của theme.
  //    Áp dụng cho CẢ trang chủ (page_home) — trước đây bỏ sót do điều kiện !isHome.
  const layout = activeTemplates['layout_master'];
  if (template && layout && template.templateKey !== 'layout_master') {
    const layoutHtml = await renderLiquid(layout.compiledHtml, liquidData);
    rawHtml = composeWithLayout(layoutHtml, rawHtml);
  }
  // 6) Rewrite URL tương đối (assets/, *.html) trước khi render ra DOM.
  let html = transformHtml(rawHtml, assetsBaseUrl);

  // 7) Inject menu đa cấp cho MỌI <ul data-cms-menu="..."> (fallback giữ menu mẫu của theme).
  html = await injectThemeMenus(html, 'vi');

  // Khi đã có theme/template: render DUY NHẤT nội dung theme full-width.
  // KHÔNG render header hệ thống ("ADC Smart CMS") và KHÔNG bọc trong max-w-* / container
  // (tránh giao diện theme bị co hẹp sang trái, thừa khoảng trắng bên phải).
  if (template) {
    return (
      <div className="w-full min-h-screen">
          <div dangerouslySetInnerHTML={{ __html: html }} />
        {/* Form thu thập khách hàng (nếu template khai báo) */}
        {formCode && formFields.length > 0 ? (
          <section className="mx-auto max-w-6xl px-4 py-8 border-t border-slate-200">
            <h2 className="text-xl font-bold text-slate-800 mb-4">Liên hệ với chúng tôi</h2>
            <PublicForm formCode={formCode} fields={formFields} />
          </section>
        ) : null}
      </div>
  );
}

  // Fallback: chưa có theme -> hiển thị header hệ thống + thông báo.
  return (
    <div className="min-h-screen bg-white">
      {/* Header: menu đa cấp render từ API (chỉ dùng khi chưa có theme) */}
      <header className="border-b border-slate-200 bg-white sticky top-0 z-40">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between gap-6">
          <Link href="/" className="text-lg font-bold text-slate-800">
            ADC Smart CMS
          </Link>
          <PublicMenu items={(menu as MenuTreeResult | null)?.items ?? []} locale="vi" />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-800">
          <h1 className="text-lg font-semibold mb-2">Chưa có giao diện</h1>
          <p className="text-sm">
            Chưa tìm thấy theme/template cho trang này. Vui lòng import theme trong Admin
            (Quản lý Giao diện) rồi thử lại.
          </p>
        </div>

        {/* Form thu thập khách hàng (nếu template khai báo) */}
        {formCode && formFields.length > 0 ? (
          <section className="mt-10 border-t border-slate-200 pt-8">
            <h2 className="text-xl font-bold text-slate-800 mb-4">Liên hệ với chúng tôi</h2>
            <PublicForm formCode={formCode} fields={formFields} />
          </section>
        ) : null}
      </main>
    </div>
  );
}

