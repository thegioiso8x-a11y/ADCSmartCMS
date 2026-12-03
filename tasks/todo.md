# TODO Checklist — Audit & Dọn dẹp ADCSmartCMS

> Nguồn chi tiết: `tasks/plan.md`. Đánh dấu `[x]` khi hoàn thành + verify.
> Quy ước: mỗi task = 1 commit nhỏ; không trộn refactor với bug fix.

## Wave 0 — Baseline
- [x] **T00** Làm mới graph (`graphify update .`) + chốt baseline build/tsc/eslint

## Wave 1 — P0 Security
- [x] **T01** Chặn anonymous 3 endpoint debug theme (`import-theme`, `generate-schema`, `reparse-schema`)
- [x] **T02** Gắn auth cho `POST /entries`, `PUT /entries/{id}/status`, `GET /entries/{id}/versions`, `GET /entries/{id}`; đánh dấu `.AllowAnonymous()` cho GET public
- [x] **T03** Gắn auth cho POST variants/promotions, RBAC check/roles/permissions, AI generate-seo/translate
- [x] **T04** Tắt `POST /api/auth/register` (luôn trả 404, không chạm DB)
- [x] **T04b** Chặn leo thang qua `POST/PUT/DELETE /api/users` + RBAC (yêu cầu super admin)
- [x] **T05** Xoay vòng & tách secrets khỏi `appsettings.json` (env/user-secrets + template)
- [x] **T06** Hardening upload media (allowlist, max size, nosniff, kiểm tra folder thuộc site)

## Wave 2 — P1 Chức năng
- [x] **T07** `PageBlockSeeder` tạo entry `published` + `published_at`
- [x] **T08** Trang chủ chỉ lấy content type `page` (bỏ `loadEntries(null,...)`)
- [x] **T09** SP filter trả `status`; UI hiển thị đúng + nút publish gọi `PUT /status`
- [x] **T10** Trùng slug trả 409 thay vì 500
- [x] **T11** Sửa logic tồn kho: tôn trọng `track_inventory`, hoàn kho khi hủy/hoàn và reserve lại khi mở đơn
- [x] **T12** Validate `shippingFee`/`taxAmount`; xử lý đúng mã `free_shipping`
- [x] **T13** Áp dụng redirect 301 (middleware, exact query + cache regex 60s) + `hits_count`; sitemap dùng `primary_domain` + `route_slug`
- [x] **T14** Trả 404 thật cho route không tồn tại (bỏ fallback `page_home`)
- [x] **T15** Truyền `routePrefix` khi tạo `entry.url` ở trang detail
- [x] **T16** Chuẩn hóa slug nhất quán giữa list link và detail lookup
- [x] **T17** Endpoint lookup entry theo slug (bỏ giới hạn 100 bản ghi)
- [x] **T18** Clamp `pageSize` (≤100) và giới hạn `filtersJson`
- [x] **T19** Sửa regex inject menu với `<ul>` lồng nhau
- [x] **T20** Resolve href menu `entry`/`collection` thành route slug thật
- [x] **T21** Lưu Page Builder nguyên tử (batch endpoint, bắt buộc có `blocks`) + map đúng component type
- [x] **T22** `DateWidget` hiển thị/giữ giá trị datetime khi sửa entry
- [x] **T23** Generate schema gửi `siteId`, bỏ fallback GUID hardcode
- [x] **T24** Không trả chi tiết exception/SQL ra client
- [x] **T25** Đồng bộ port 5088 + CORS theo cấu hình
- [x] **T26** Đưa `route_slug` vào schema base (hoặc gộp migration)
- [x] **T27** Validate `sortField`/`sortDir`
- [x] **T28** Cho sửa `linkType`/`targetEntryId`/`isVisible` của menu item
- [x] **T29** Validate form submission theo `fields_schema` (nhận number dạng JSON/số chuỗi) + rate-limit

## Wave 3 — Cleanup (song song)
- [x] **T30** Xóa dead `TemplateViewer` + unused imports (eslint 0 warning)
- [x] **T31** Gom helper asset URL (`lib/assetUrl.ts`)
- [x] **T32** Gom `formatVnd` (`lib/format.ts`)
- [x] **T33** Gom `parseJsonObject`
- [x] **T34** Gom `isImage`/`isVideo` (`lib/media.ts`)
- [x] **T35** Gom status color maps (`lib/ecommerce.ts`)
- [x] **T36** Hợp nhất type trùng vào `lib/types.ts`
- [x] **T37** Hợp nhất 2 UI quản lý user
- [x] **T38** Bỏ double-fetch theme/templates ở public page (4 → 2 request)
- [x] **T39** Xóa nhánh home fallback chết (`home_hero`/`home_services`)
- [x] **T40** Gom helper JSON backend
- [x] **T41** Gom `DisplayNameOf`
- [x] **T42** Sửa `lib/types.ts` lỗi thời (`FieldDefinition.id` bắt buộc)
- [x] **T43** Dashboard dùng dữ liệu thật hoặc gắn nhãn demo
- [x] **T44** Xóa export không dùng (`loadEntryDetail`, `fullAssetUrl`)
- [x] **T45** Tách helper `[[...slug]]/page.tsx` → `lib/publicPage.ts` (refactor thuần)
- [x] **T46** (Tùy chọn) Tách `themes/page.tsx`
- [x] **T47** Thay `any` ở `entries/page.tsx` bằng helper lỗi
- [x] **T48** Đồng bộ `KIND_OPTIONS`/`KIND_COLOR`

## Điều kiện hoàn tất mỗi task
- [ ] Build BE PASS (0 warning/0 error)
- [ ] `npx tsc --noEmit` PASS
- [ ] `npx eslint src` PASS (0 error; cleanup phải 0 warning)
- [ ] Có kiểm chứng tái hiện bug trước fix và pass sau fix (curl/UI)
- [ ] Không phát sinh thay đổi ngoài phạm vi task
