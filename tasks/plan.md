# Kế hoạch Audit & Dọn dẹp — ADCSmartCMS

> Trạng thái: **ĐÃ DUYỆT** — mới tạo kế hoạch, **chưa sửa mã nguồn**.
> Ngày lập: 2026-12-02 · Baseline commit: `8758152`

---

## 1. Phạm vi & phương pháp

### 1.1 Yêu cầu
1. Đọc `graphify-out/GRAPH_REPORT.md`, **đối chiếu trực tiếp với mã nguồn**.
2. Xác minh & liệt kê bug thật, ưu tiên theo mức nghiêm trọng.
3. Liệt kê code thừa / trùng lặp / dọn dẹp an toàn.
4. Chia task nhỏ, độc lập (file này + `tasks/todo.md`).
5. **Không sửa mã nguồn** trong bước này.

### 1.2 Cách xác minh (đã thực hiện)
| Bước | Lệnh / cách làm | Kết quả |
|---|---|---|
| Build BE | `dotnet build AdcSmartCms.sln -v q --nologo` | PASS, 0 warning / 0 error |
| Type-check FE | `npx tsc --noEmit` (adc-cms-admin) | PASS |
| Lint FE | `npx eslint src` | 0 error, **3 warning** (dead code) |
| Test suite | tìm `*Tests*.csproj` / `tests/` | **Không có test tự động** |
| Đối chiếu endpoint ↔ auth | script quét `Map*` + `.RequireAuthorization()` | 16 endpoint **không có attribute auth** |
| Đọc SQL DDL / SP / trigger | `data/*.sql` | xác nhận constraint, status filter, `reserved_quantity` |
| Đọc từng file nghi vấn | view/grep toàn bộ `src/` + `adc-cms-admin/src/` | liệt kê dưới đây |

### 1.3 Độ tin cậy của GRAPH_REPORT
- Report **chỉ là cấu trúc** (node/edge/community): không chứa danh sách bug, không có static-analysis.
- Report ghi "Built from commit `a7536edd`" nhưng HEAD là `8758152` → **graph lệch 1 commit** (commit mới thêm `HtmlToLiquidConverter`, `CollectionEntrySeeder`). Cần `graphify update .` trước khi dùng lại.
- Gợi ý **hành động được**:
  - `[[...slug]]/page.tsx` cohesion 0.06 → file 329 dòng gánh 8 trách nhiệm → tách helper thuần (D16).
  - `MenuItemNode` / `ThemeTemplate` / `FilterEntriesResponse` xuất hiện nhiều nơi → trùng type (D07).
  - `useAuthStore` là bridge lớn nhưng **token trong store không được `lib/api.ts` dùng** → 2 nguồn auth song song (D07/D08).
- Gợi ý **KHÔNG hành động được** (nhiễu): "CancellationToken", "react", "antd", "AiSettingsDto" — chỉ là hub phụ thuộc; 338 isolated node chủ yếu là property của DTO.

---

## 2. BUG ĐÃ XÁC MINH (theo mức nghiêm trọng)

Ký hiệu: **P0** = bảo mật nghiêm trọng, **P1** = lỗi chức năng lớn, **P2** = trung bình, **P3** = thấp.
Mọi kết luận đều kèm `file:line` đã đọc trực tiếp.

### P0 — Bảo mật

#### B01. Endpoint debug theme không yêu cầu xác thực (arbitrary file write + DB mutation)
- **Bằng chứng**: `src/AdcSmartCms.Api/Endpoints/ThemeEndpoints.cs:20` (`POST /api/debug/import-theme`), `:138` (`POST /api/debug/generate-schema/{id}`), `:185` (`POST /api/debug/reparse-schema/{id}`) — không có `.RequireAuthorization()`.
- **Hệ quả**: người lạ upload ZIP → ghi file tĩnh vào `wwwroot/themes` cùng origin API (có thể chứa JS/HTML → stored XSS), tạo content type, seed menu/entry. Không cần đăng nhập.
- **Gốc rễ**: minimal API mặc định anonymous khi không có fallback policy; thiếu attribute.

#### B02. 16 endpoint thiếu attribute auth (trong đó nhiều endpoint ghi/xóa)
- **Bằng chứng** (đã quét):
  - `ContentEndpoints.cs:94` `POST /api/entries` — tạo entry.
  - `ContentEndpoints.cs:161` `PUT /api/entries/{id}/status` — **tự publish** entry.
  - `ContentEndpoints.cs:205` `GET /api/entries/{id}/versions` — lộ lịch sử/draft.
  - `ContentEndpoints.cs:118` `GET /api/entries/{id}` (anonymous, trả cả draft).
  - `EcommerceEndpoints.cs:12` `POST /api/ecommerce/variants`, `:84` `POST /api/ecommerce/promotions`.
  - `RbacEndpoints.cs:10` `POST /api/rbac/check`, `:34/:43` `GET /api/rbac/users/{id}/roles|permissions`.
  - `AiEndpoints.cs:10/:19` `POST /api/ai/generate-seo|translate`.
  - (Các GET public hợp lệ: `content-types`, `content-types/{id}/fields`, `menus`, `menus/list`, `themes`, `templates`, `seo/sitemap`, `forms/{code}/submit`, `ecommerce/orders` POST.)
- **Hệ quả**: ghi dữ liệu không cần đăng nhập; `PUT status` cho phép publish nội dung tùy ý; đọc draft.
- **Gốc rễ**: không có fallback authorization policy + không đánh dấu `AllowAnonymous` tường minh cho endpoint public.

#### B03. Đăng ký công khai + không enforce RBAC → leo thang đặc quyền toàn hệ thống
- **Bằng chứng**: `AuthEndpoints.cs:34` `POST /api/auth/register` (.AllowAnonymous); `AuthEndpoints.cs:79` `POST /api/users` nhận `IsSuperAdmin`; không endpoint nào (ngoài AI settings) kiểm tra role/permission — `IRbacService` chỉ dùng trong `RbacEndpoints`.
- **Hệ quả**: bất kỳ ai gọi register → có JWT → tạo user `isSuperAdmin=true`, xóa user, sửa theme/site/nội dung. `RequireAuthorization` một mình **không đủ**.
- **Gốc rễ**: register "(dùng để test)" lọt vào production; chưa có policy `SuperAdmin`/RBAC cho endpoint quản trị.

#### B04. Bí mật (mật khẩu SQL `sa`, JWT signing key) bị commit vào git
- **Bằng chứng**: `src/AdcSmartCms.Api/appsettings.json:2-9` (đã `git ls-files` xác nhận tracked).
- **Hệ quả**: lộ toàn bộ DB + khả năng giả mạo JWT. `.gitignore` chỉ ignore `appsettings.*.json`, không ignore file base.
- **Gốc rễ**: cấu hình môi trường đặt sai chỗ; không dùng user-secrets/env.

#### B05. Upload media không giới hạn loại/kích thước, phục vụ cùng origin
- **Bằng chứng**: `MediaEndpoints.cs:45-100` — chỉ kiểm tra `file.Length > 0`, giữ nguyên phần mở rộng `Path.GetExtension(file.FileName)`; `Program.cs:98-107` serve `/uploads` bằng `UseStaticFiles`.
- **Hệ quả**: upload `.html`/`.svg` → stored XSS/serve nội dung tùy ý trên domain API; file lớn → đầy đĩa. Không kiểm tra `folderId` thuộc site.
- **Gốc rễ**: thiếu allowlist MIME/extension + giới hạn dung lượng + header `nosniff`.

### P1 — Lỗi chức năng lớn

#### B06. Entry `page` được seed ở trạng thái `draft` → template trang tĩnh không bao giờ render
- **Bằng chứng**: `PageBlockSeeder.cs:45-54` insert `status='draft'`, không set `published_at`; SP lọc `e.status='published'` (`data/Stored_Bo_Loc.sql:69`); `publicData.findEntryBySlug` dùng filter.
- **Hệ quả**: `/gioi-thieu`, `/lien-he` mất toàn bộ block/entry. HANDOFF chỉ verify DB rows, chưa verify render.

#### B07. Trang chủ lấy entry mới nhất của **mọi** content type, không phải `page`
- **Bằng chứng**: `adc-cms-admin/src/app/(public)/[[...slug]]/page.tsx:154` và `:194` gọi `loadEntries(null, 1, 1)` (null = all types).
- **Hệ quả**: sau khi seed collection (news/service `published`) thì trang chủ đọc nhầm entry news → block home rỗng/sai. Trang chủ phụ thuộc thứ tự seed.

#### B08. Admin không thể publish entry; cột trạng thái luôn hiển thị "draft"
- **Bằng chứng**: SP result set 1 không trả `status` (`Stored_Bo_Loc.sql:96-105`), nhưng UI đọc `dataIndex:'status'` (`entries/page.tsx:342-350`) → luôn `'draft'`; không có nút gọi `PUT /api/entries/{id}/status` (grep toàn FE: không có).
- **Hệ quả**: nội dung tạo qua admin không bao giờ hiển thị public (SP chỉ trả published). Lỗi chặn toàn bộ luồng xuất bản.

#### B09. Trùng slug trả 500 thay vì 409
- **Bằng chứng**: `ContentRepository.cs` insert locale trực tiếp (`InsertLocaleSql`); DB có unique index `IX_entry_locales_site_slug` (`data_SmartCMS.sql:233`); `ContentEndpoints.cs:94` không bắt `SqlException`.
- **Hệ quả**: user nhập slug trùng → 500 "Unhandled exception"; UI chỉ báo lỗi chung.

#### B10. Logic tồn kho sai (track_inventory, reserved_quantity)
- **Bằng chứng**: `EcommerceRepository.cs:111-116` `DecreaseStockSql` luôn trừ `stock_quantity` + tăng `reserved_quantity` kể cả `track_inventory=0`; chỉ kiểm tra tồn khi `TrackInventory` (`:380`). Không có chỗ nào giảm `reserved_quantity` (grep toàn repo).
- **Hệ quả**: variant không track tồn kho bị trừ âm/đơn fail; reserved tăng vĩnh viễn; xóa/hủy đơn không hoàn kho.

#### B11. Tổng tiền đơn hàng tin dữ liệu client; mã `free_shipping` vô tác dụng
- **Bằng chứng**: `EcommerceEndpoints.cs:154-175` không validate `ShippingFee`/`TaxAmount`; `EcommerceRepository.CreateOrderAsync:359+` dùng trực tiếp; `EvaluatePromotion` (`:568-593`) trả `discount=0` cho `free_shipping` nhưng vẫn tăng `used_count`.
- **Hệ quả**: client gửi `shippingFee` âm để giảm tổng; coupon freeship tiêu lượt mà không miễn phí ship.

#### B12. Redirect 301 chưa bao giờ được áp dụng; sitemap hardcode domain
- **Bằng chứng**: trigger ghi `cms_seo_redirects` (`data/Trigger_SEO_Redirect.sql`), nhưng không có `middleware.ts` trong FE và không có resolver trong BE (grep `old_path/hits_count` ngoài repository = rỗng). `ContentRepository.cs:452` hardcode `https://tech.adccms.vn/`.
- **Hệ quả**: đổi slug → link cũ 404 (không 301); sitemap sai domain + sai route alias (`route_slug`).

#### B13. Public route trả 200 cho URL không tồn tại (soft 404)
- **Bằng chứng**: `page.tsx:131` + `pickTemplate` (`:44-47`) fallback `page_home`/`layout_master`; không gọi `notFound()`.
- **Hệ quả**: mọi URL rác render trang chủ với HTTP 200 → SEO phạt, không có 404 thật.

#### B14. Link trong trang detail mất route prefix
- **Bằng chứng**: `page.tsx:224` `entryToLiquidData(entry)` không truyền `routePrefix` → `entry.url = /{slug}`; converter dùng `{{ entry.url }}` cho `data-cms-link="detail"` (`HtmlToLiquidConverter.cs:210`).
- **Hệ quả**: link "quay lại danh sách"/breadcrumb trong template detail trỏ sai `/{slug}`.

#### B15. Chuẩn hóa slug không nhất quán giữa list và detail
- **Bằng chứng**: list tạo URL bằng `slugify(slug)` (`page.tsx:62-77`); `findEntryBySlug` so sánh **raw** `e.slug === slug` (`publicData.ts:262-268`).
- **Hệ quả**: slug DB có dấu/hoa → link list `/tin-tuc/tin-tuc-abc` nhưng detail tìm `'Tin Tức ABC'` → 404.

#### B16. Tìm entry theo slug chỉ quét 100 bản ghi đầu
- **Bằng chứng**: `publicData.ts:266` `loadEntries(contentTypeApiId, 1, 100)` rồi `find` client-side.
- **Hệ quả**: site > 100 bài → detail các bài cũ 404. Không có endpoint lookup theo slug.

#### B17. `pageSize` không giới hạn (public DoS)
- **Bằng chứng**: `ContentEndpoints.cs:128-155` nhận `pageSize` tùy ý (`:154`); SP `FETCH NEXT @page_size` (`Stored_Bo_Loc.sql:120-121`).
- **Hệ quả**: `?pageSize=2000000000` → query nặng, cạn memory/timeout.

#### B18. Regex inject menu làm hỏng HTML khi menu mẫu lồng nhau
- **Bằng chứng**: `themeMenu.ts:110` `<ul ...>([\s\S]*?)</ul>` dừng ở `</ul>` đầu tiên (của menu con) → thay xong còn `</li></ul>` dư.
- **Hệ quả**: DOM theme vỡ (thẻ đóng dư) khi theme có mega-menu mẫu.

#### B19. Href menu `entry`/`collection` sai
- **Bằng chứng**: `themeMenu.ts:35-41` trả `/${targetEntryId}` (GUID) hoặc `/`.
- **Hệ quả**: menu admin tạo trỏ 404 hoặc về trang chủ; `targetEntryId` chưa được resolve thành slug.

#### B20. Page Builder lưu không nguyên tử + sai component type
- **Bằng chứng**: `page-builder/page.tsx:493-580` chạy `Promise.all` POST/PUT/DELETE độc lập (không transaction/rollback); `:546` dùng `componentTypeId` của content type đang chọn cho **mọi** block.
- **Hệ quả**: lỗi giữa chừng → layout lệch DB; block gắn sai loại component.

### P2 — Trung bình

#### B21. `DateWidget` không hiển thị giá trị đang có
- **Bằng chứng**: `DynamicFormWrapper.tsx:169-176` không truyền `value` cho `DatePicker`.
- **Hệ quả**: form sửa entry có field datetime luôn trống; lưu lại có thể mất ngày.

#### B22. Nút "Generate Schema" không gửi `siteId` → ghi sai site
- **Bằng chứng**: `themes/page.tsx:407-409` gọi `/api/debug/generate-schema/{themeId}` không query; BE fallback GUID hardcode (`ThemeEndpoints.cs:152-155`).
- **Hệ quả**: đa site ghi nhầm site mặc định; đổi siteId trong store không có tác dụng.

#### B23. Hardcode site GUID / domain rải rác
- **Bằng chứng**: `useAuthStore.ts:24`, `publicApi.ts:17`, `ThemeEndpoints.cs:154`, `ContentRepository.cs:452`.
- **Hệ quả**: multi-site và môi trường khác không hoạt động; siteId không thể chọn.

#### B24. Rò rỉ thông tin lỗi (SQL/connection) ra client
- **Bằng chứng**: `Program.cs:117-125` trả `message` + `inner`; `AuthEndpoints.cs:29-30, 50-51` trả `detail = ex.Message`.
- **Hệ quả**: lộ chi tiết hạ tầng cho người dùng cuối.

#### B25. Port dev không khớp
- **Bằng chứng**: `Properties/launchSettings.json` dùng `5288`; FE mặc định `5088` (`lib/api.ts:4`, `publicApi.ts:13`); HANDOFF ghi 5088.
- **Hệ quả**: `dotnet run` + `npm run dev` mặc định không nói chuyện được.

#### B26. CORS hardcode `http://localhost:3000`
- **Bằng chứng**: `Program.cs:90`.
- **Hệ quả**: môi trường/staging domain khác bị chặn.

#### B27. `route_slug` không có trong schema base
- **Bằng chứng**: `data/data_SmartCMS.sql` không chứa `route_slug`; chỉ có trong `data/Migration_RouteSlug.sql`; nhưng `ContentRepository.SelectContentTypesSql` select `ct.route_slug`.
- **Hệ quả**: cài mới chỉ chạy `data_SmartCMS.sql` → API 500.

#### B28. Sort không hợp lệ làm phân trang không ổn định
- **Bằng chứng**: `ContentEndpoints.cs:145-150` nhận `sortField`/`sortDir` tùy ý; SP chỉ xử lý `published_at|title|<field_key>` (`Stored_Bo_Loc.sql:113-119`).
- **Hệ quả**: sortField sai → mọi dòng NULL → thứ tự ngẫu nhiên giữa các trang.

#### B29. Sửa menu item không đổi được linkType/targetEntryId/isVisible
- **Bằng chứng**: `menus/page.tsx:270-276` chỉ gửi 3 trường; `UpdateMenuItemRequest` (`MenuDtos.cs`) không có các trường này.
- **Hệ quả**: UI cho sửa nhưng thay đổi bị bỏ qua im lặng.

#### B30. Form public không validate server-side + không chống spam
- **Bằng chứng**: `FormEndpoints.cs:11-40` nhận mọi key/value, chỉ kiểm tra là JSON object.
- **Hệ quả**: bypass required, spam submissions.

### P3 — Thấp / cải thiện
- **B31** `SortableTree` không thể kéo mục con ra root dù comment mô tả "root drop zone" (`SortableTree.tsx:53,215-224`).
- **B32** `transformHtml` tham số `routePrefix` gần như luôn `''`; link nội bộ `.html` bị rewrite về root (`transformHtml.ts:209`) — liên quan B14.
- **B33** `publicApi` vẫn gắn `PUBLIC_API_TOKEN` và comment nói endpoint cần JWT (đã sai hiện trạng) (`publicApi.ts:9, 25`).
- **B34** `renderLiquid` chèn `e.message` trực tiếp vào HTML lỗi (`liquid.ts:280-282`) — chỉ ảnh hưởng template author.
- **B35** Sitemap không escape `changefreq` + bỏ qua `route_slug` (`ContentRepository.cs:452`).
- **B36** Media picker tải toàn bộ asset (không lọc folder) — hiệu năng nhỏ (`MediaPickerModal.tsx:61`).
- **B37** `themeCode` đã validate snake_case ≤100 → an toàn (không phải bug).

---

## 3. CODE THỪA / TRÙNG LẶP (dọn dẹp an toàn)

| ID | Vấn đề | Vị trí | Hướng xử lý |
|---|---|---|---|
| D01 | `TemplateViewer.tsx` **dead code** (không import; eslint báo unused) + `Spin`,`Empty` unused; `themes/page.tsx` import thừa | `themes/components/TemplateViewer.tsx`, `themes/page.tsx:4` | Xóa file + import; nếu giữ thì sửa token key + API base |
| D02 | `API_BASE` + `fullUrl()` lặp 3 nơi; `fullAssetUrl()` không dùng | `media/page.tsx:20-26`, `DynamicFormWrapper.tsx:45-52`, `MediaPickerModal.tsx:25-32`, `publicApi.ts:316` | Gom `lib/assetUrl.ts` |
| D03 | `formatVnd` lặp 4 file | `customers/page.tsx`, `OrdersTab.tsx`, `PromotionsTab.tsx`, `VariantsTab.tsx` | Gom `lib/format.ts` |
| D04 | `parseJsonObject` lặp 3 nơi | `entries/page.tsx:115`, `VariantsTab.tsx:81`, `publicData.ts:83` | Gom `lib/json.ts` |
| D05 | `isImage`/`isVideo` lặp | `media/page.tsx:37`, `MediaPickerModal.tsx:35` | Gom `lib/media.ts` |
| D06 | `ORDER_STATUS_COLOR` / `PAYMENT_STATUS_COLOR` lặp | `customers/page.tsx:59`, `OrdersTab.tsx:125` | Gom `lib/ecommerce.ts` |
| D07 | Type trùng: `UserRow` (2), `ThemeTemplate` (2), `MenuItemNode` (2), `FilterEntriesResponse` (2) | `users/page.tsx`, `rbac/components/UsersTab.tsx`, `publicData.ts`, `TemplateViewer.tsx`, `lib/types.ts` | Hợp nhất vào `lib/types.ts` |
| D08 | Hai UI quản lý user gần như trùng (430 vs 371 dòng) | `users/page.tsx` + `rbac/components/UsersTab.tsx` | Giữ 1 component dùng chung |
| D09 | Public page fetch theme/templates **2 lần** mỗi request | `page.tsx:121-126` (`loadActiveTheme` + `getAvailableTemplates` cùng tự fetch) | `loadActiveTheme` trả luôn `templateKeys` |
| D10 | Nhánh fallback `isHome` lặp logic block + key hardcode `home_hero`/`home_services` | `page.tsx:191-208` (dead khi có `page_home`) | Xóa nhánh chết sau B07 |
| D11 | Helper JSON lặp trong BE | `ContentRepository`, `EcommerceRepository`, `MenuRepository`, `Endpoints/ContentEndpoints` | `Infrastructure/Data/JsonHelpers.cs` |
| D12 | `DisplayNameOf` lặp | `AutoSchemaGenerator.cs`, `PageBlockSeeder.cs` | Gom `ThemeNaming.DisplayNameOf` |
| D13 | Type/comment lỗi thời | `lib/types.ts:9,15,21,39` nói "backend chưa trả" nhưng BE đã trả `id` | Cập nhật type (`FieldDefinition.id` bắt buộc) |
| D14 | Dashboard toàn mock data | `app/dashboard/page.tsx:71-75,106-110` | Thay API thật hoặc gắn nhãn "demo" |
| D15 | Export không dùng | `publicData.loadEntryDetail`, `publicApi.fullAssetUrl` | Xóa hoặc dùng (B16) |
| D16 | `page.tsx` 329 dòng, cohesion 0.06 (graph) | `page.tsx` | Tách helper thuần sang `lib/publicPage.ts` |
| D17 | `themes/page.tsx` 1002 dòng | `themes/page.tsx` | Tách component — **tùy chọn, rủi ro cao, để cuối** |
| D18 | `any` trong `entries/page.tsx` dù `.cursorrules` cấm | `entries/page.tsx:156,220,305,318` | Helper `getApiError(err)` |
| D19 | `KIND_OPTIONS` thiếu `page`, `KIND_COLOR` thiếu `component` | `content-types/page.tsx:21-33` | Đồng bộ với BE |

---

## 4. TASK BREAKDOWN (nhỏ, độc lập, có thứ tự)

Quy ước **AC** = acceptance criteria, **V** = cách verify. Mọi task chạy lại `dotnet build` + `npx tsc --noEmit` + `npx eslint src` (khi chạm FE).
Không có test suite → mỗi task cần 1–2 smoke test thủ công (curl/UI) ghi trong AC.

### Wave 0 — Chuẩn bị (không đổi hành vi)
| ID | Task | Files | AC / V | Phụ thuộc |
|---|---|---|---|---|
| T00 | Làm mới graph + chốt baseline | `graphify-out/` | `graphify update .`; report ghi đúng HEAD; build/tsc/eslint PASS như hiện tại | — |

### Wave 1 — P0 Security
| ID | Task | Files | AC / V | Phụ thuộc |
|---|---|---|---|---|
| T01 | Bảo vệ 3 endpoint debug theme | `ThemeEndpoints.cs` | Không token → 401; token thường → 403; token admin → 201/200; cập nhật `README_API.md` | T00 |
| T02 | Gắn auth cho endpoint ghi/xóa còn thiếu (Content) | `ContentEndpoints.cs` | `POST /entries`, `PUT status`, `GET versions`, `GET /entries/{id}` (draft) → 401 khi không token; GET public đánh dấu `.AllowAnonymous()` tường minh | T00 |
| T03 | Gắn auth cho endpoint Ecommerce/RBAC/AI còn thiếu | `EcommerceEndpoints.cs`, `RbacEndpoints.cs`, `AiEndpoints.cs` | POST variants/promotions, RBAC check/roles, AI generate/translate → 401; orders/forms public giữ nguyên + `.AllowAnonymous()` | T00 |
| T04 | Tắt đăng ký công khai + chặn leo thang đặc quyền | `AuthEndpoints.cs`, `Program.cs` | register 404/403 (hoặc chỉ khi env `ALLOW_PUBLIC_REGISTER=true`); `/api/users` + `/api/rbac/*` yêu cầu `is_super_admin`; user thường → 403 | T02,T03 |
| T05 | Xoay vòng & tách secrets khỏi repo | `appsettings.json`, `.gitignore`, `README` | File base chỉ còn placeholder; app đọc env/user-secrets; `git grep` không còn mật khẩu/secret; rotation thực hiện ngoài repo | — |
| T06 | Hardening upload media | `MediaEndpoints.cs`, `Program.cs` | Allowlist extension/MIME, max size (VD 20MB), `nosniff` + `Content-Disposition`; `.html/.js/.exe` → 400; `folderId` phải thuộc `siteId` | — |

### Wave 2 — P1 Chức năng
| ID | Task | Files | AC / V | Phụ thuộc |
|---|---|---|---|---|
| T07 | Seed page entry ở trạng thái published | `PageBlockSeeder.cs` | `status='published'`, `published_at=SYSDATETIMEOFFSET()`; seed idempotent; `/gioi-thieu` trả entry qua filter | — |
| T08 | Trang chủ chỉ lấy entry content type `page` | `page.tsx` | `loadEntries('page',1,1)` hoặc API page riêng; trang chủ render đúng block sau khi seed collection | T07 |
| T09 | Trả `status` trong filter + cột & thao tác publish | `data/Stored_Bo_Loc.sql`, `entries/page.tsx` | SP trả `e.status`; UI đúng; nút publish gọi `PUT /status`; published hiện ở public | — |
| T10 | Trùng slug → 409 | `ContentRepository.cs`, `ContentEndpoints.cs` | Bắt `SqlException 2601/2627` hoặc pre-check → 409; test 2 entry cùng slug | — |
| T11 | Sửa tồn kho & reserved | `EcommerceRepository.cs` | Không trừ kho khi `track_inventory=0`; reserved chỉ tăng khi tracking; hủy/xóa đơn hoàn kho + giảm reserved; test 3 case | — |
| T12 | Validate tiền đơn + free_shipping | `EcommerceEndpoints.cs`, `EcommerceRepository.cs` | `shippingFee/taxAmount < 0` → 400; freeship set ship=0; tổng = subtotal - discount + ship + tax | — |
| T13 | Áp dụng redirect 301 + sitemap đúng domain | `middleware.ts` (mới) hoặc BE middleware; `ContentRepository.cs` | old_path → 301 new_path + tăng `hits_count`; sitemap dùng `primary_domain` + route_slug; hỗ trợ `is_regex` | T00 |
| T14 | 404 thật cho route không tồn tại | `page.tsx` | Slug không có template/entry → `notFound()` → HTTP 404 | T08 |
| T15 | Sửa `entry.url` ở detail (route prefix) | `page.tsx` | `{{ entry.url }}` = `/tin-tuc/{slug}`; test 1 template detail | T14 |
| T16 | Chuẩn hóa slug nhất quán | `page.tsx`, `publicData.ts` | So sánh slug normalize 2 phía; slug DB có dấu vẫn mở được | T15 |
| T17 | Endpoint lookup entry theo slug | `ContentEndpoints.cs`, `ContentRepository.cs`, `publicData.ts` | `GET /api/entries/by-slug` trả entry published; detail không phụ thuộc 100 bản ghi | T16 |
| T18 | Clamp `pageSize`/`filtersJson` | `ContentEndpoints.cs` | `pageSize>100` → 100; `<=0` → 10; request lớn không treo | — |
| T19 | Sửa inject menu với `<ul>` lồng nhau | `themeMenu.ts` | Parse cân bằng thẻ; theme mega-menu render đúng, không thẻ dư | — |
| T20 | Resolve href menu đúng | `MenuDtos.cs`, `MenuRepository.cs`, `themeMenu.ts` | `entry` → `/{route_slug}/{entry_slug}`; `collection` → `/{route_slug}`; test menu admin tạo | — |
| T21 | Lưu Page Builder nguyên tử | endpoint batch mới + `page-builder/page.tsx` | 1 request transaction; fail → rollback; block dùng đúng component type | — |
| T22 | `DateWidget` hiển thị giá trị | `DynamicFormWrapper.tsx` | Sửa entry có datetime thấy đúng ngày; lưu không mất | — |
| T23 | Generate schema gửi/không hardcode siteId | `themes/page.tsx`, `ThemeEndpoints.cs` | Request có `siteId`; thiếu → 400 (không fallback GUID); test 2 site | — |
| T24 | Không rò rỉ chi tiết lỗi | `Program.cs`, `AuthEndpoints.cs` | Response chỉ message chung + `traceId`; log chi tiết server-side | — |
| T25 | Đồng bộ port + CORS theo config | `launchSettings.json`, `Program.cs`, `.env.example` | `dotnet run` lắng nghe 5088; CORS đọc `ALLOWED_ORIGINS` | — |
| T26 | Đưa `route_slug` vào schema base | `data/data_SmartCMS.sql` + README setup | Cài mới chỉ với schema base không lỗi; migration idempotent | — |
| T27 | Validate sort field/dir | `ContentEndpoints.cs`, `Stored_Bo_Loc.sql` | Sort ngoài whitelist → 400/fallback; sortDir chỉ ASC/DESC | T18 |
| T28 | Cho sửa linkType/target/isVisible của menu item | `MenuDtos.cs`, `MenuRepository.cs`, `MenuEndpoints.cs`, `menus/page.tsx` | PUT cập nhật 3 trường; validate như create; UI gửi đủ | T20 |
| T29 | Validate submission theo `fields_schema` | `FormRepository.cs`, `FormEndpoints.cs` | Thiếu required/bad type → 400; rate-limit cơ bản | — |

### Wave 3 — Cleanup (song song được, mỗi task 1 commit)
| ID | Task | Files | AC / V | Phụ thuộc |
|---|---|---|---|---|
| T30 | Xóa dead `TemplateViewer` + unused imports | `TemplateViewer.tsx`, `themes/page.tsx` | eslint 0 warning; build PASS | — |
| T31 | Gom helper asset URL | `lib/assetUrl.ts` + 3 file | UI không đổi; tsc/eslint PASS | — |
| T32 | Gom `formatVnd` | `lib/format.ts` + 4 file | Output giữ nguyên | — |
| T33 | Gom JSON parse | `lib/json.ts` (hoặc dùng `publicData`) | Hành vi không đổi; xóa 2 bản trùng | — |
| T34 | Gom media type check | `lib/media.ts` + 2 file | Hành vi không đổi | T31 |
| T35 | Gom status color maps | `lib/ecommerce.ts` + 2 file | UI không đổi | — |
| T36 | Hợp nhất types trùng | `lib/types.ts` + 4 file | tsc PASS; xóa định nghĩa trùng | T30 |
| T37 | Hợp nhất UI quản lý user | `users/page.tsx`, `rbac/UsersTab.tsx` | 1 nguồn duy nhất; chức năng tương đương; test CRUD + gán role | T04 |
| T38 | Bỏ double-fetch public theme/templates | `publicData.ts`, `page.tsx` | Request/trang giảm 4→2; UI không đổi | T08 |
| T39 | Xóa nhánh home fallback chết | `page.tsx` | Không còn `home_hero/home_services`; render không đổi | T08,T14 |
| T40 | Gom helper JSON BE | `Infrastructure/Data/*.cs` | Build PASS; SQL/hành vi không đổi | — |
| T41 | Gom `DisplayNameOf` | `AutoSchemaGenerator.cs`, `PageBlockSeeder.cs`, `ThemeNaming` | Build PASS | T40 |
| T42 | Sửa type/comment lỗi thời | `lib/types.ts` | `FieldDefinition.id` bắt buộc; comment khớp DTO; tsc PASS | T36 |
| T43 | Dashboard dùng dữ liệu thật | `dashboard/page.tsx` | API thật hoặc badge "demo"; không còn số liệu giả ngầm | — |
| T44 | Xóa export không dùng | `publicData.ts`, `publicApi.ts` | grep không còn usage; tsc PASS | T17 |
| T45 | Tách helper public page | `page.tsx` → `lib/publicPage.ts` | Refactor thuần, output HTML trước/sau giống nhau | T14,T16 |
| T46 | (Tùy chọn) Tách `themes/page.tsx` | `themes/*` | Chỉ sau khi ổn định; hành vi không đổi | T23 |
| T47 | Thay `any` bằng helper lỗi | `entries/page.tsx` | eslint PASS; UI không đổi | — |
| T48 | Đồng bộ `KIND_OPTIONS`/`KIND_COLOR` | `content-types/page.tsx` | UI không crash với kind lạ | — |

### Ghi chú phụ thuộc
- T01–T04 cùng chủ đề auth, nên review chung.
- T07→T08→T14→T15→T16→T17 là chuỗi trên public rendering; làm tuần tự để tránh conflict `page.tsx`.
- T20 mở rộng DTO/repo trước, sau đó T28.
- Cleanup độc lập, trừ các task ghi rõ.

---

## 5. Ngoài phạm vi / Rủi ro
- **Không** purge git history chứa secret trong đợt này (cần `filter-repo` + force-push; tách task, cần approve).
- Thêm test project (`AdcSmartCms.Tests`) là **đề xuất**, chưa nằm trong task mặc định vì repo chưa có hạ tầng test.
- Refactor `themes/page.tsx` (T46) rủi ro cao, để cuối.
- Cần xác nhận nghiệp vụ trước khi sửa: B12 (redirect ở FE hay BE), B20 (component type mapping), B23 (multi-site có trong scope?).

## 6. Definition of Done (chung)
- [ ] `dotnet build AdcSmartCms.sln -v q --nologo` → 0 warning/0 error.
- [ ] `npx tsc --noEmit` → PASS; `npx eslint src` → 0 error (0 warning sau cleanup).
- [ ] Mỗi bug fix có ≥1 kiểm chứng tái hiện được (curl/UI) ghi trong PR.
- [ ] Không trộn refactor với bug fix trong cùng commit.
- [ ] Cập nhật `README_API.md` khi thay đổi auth/endpoint.
