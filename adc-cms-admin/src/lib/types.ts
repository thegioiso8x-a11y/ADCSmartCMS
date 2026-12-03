// Kiểu dữ liệu dùng chung cho các trang Dashboard (khớp DTO backend .NET).

/** GET /api/content-types -> ContentTypeDto */
export interface ContentType {
  id: string;
  apiId: string;
  displayName: string;
  kind: string;
  /** Alias SEO route (VD 'tin-tuc'); null => fallback apiId. */
  routeSlug?: string | null;
  /** Backend hiện chưa trả về; optional để UI hiển thị an toàn. */
  isLocalized?: boolean;
}

/** GET /api/content-types/{apiId}/fields -> FieldDefinitionDto */
export interface FieldDefinition {
  /** Khớp FieldDefinitionDto.Id (Guid) — backend luôn trả về. */
  id: string;
  fieldKey: string;
  displayLabel: string;
  fieldType: string;
  isRequired: boolean;
  isFilterable: boolean;
  isLocalized: boolean;
  /** Chuỗi JSON validation_rules: FieldDefinitionDto chưa map nên optional. */
  validationRules?: string | null;
}

/** Một dòng trong GET /api/entries/filter -> FilteredEntryItem */
export interface FilteredEntry {
  totalRecords: number;
  entryId: string;
  title?: string | null;
  slug?: string | null;
  baseData?: string | null;
  localizedData?: string | null;
  seoMeta?: string | null;
  publishedAt?: string | null;
  dynamicSortValue?: number | null;
  /** Trạng thái workflow (SP trả kèm từ T09). */
  status?: string | null;
}

/** Kết quả GET /api/entries/filter */
export interface FilterEntriesResponse {
  items: FilteredEntry[];
  facets: unknown[];
}

/** GET /api/menus -> MenuDto */
export interface Menu {
  id: string;
  siteId: string;
  menuCode: string;
  menuName: string;
  isActive: boolean;
  createdAt: string;
}

/** Một mục menu phẳng (bảng cms_menu_items). */
export interface MenuItem {
  id: string;
  menuId: string;
  parentId?: string | null;
  titleLocales: string;
  linkType: string;
  targetEntryId?: string | null;
  customUrl?: string | null;
  targetBlank: boolean;
  iconClass?: string | null;
  hierarchyPath?: string | null;
  sortOrder: number;
  isVisible: boolean;
}

/** Node trong cây menu trả về từ GET /api/menus. */
export interface MenuItemNode {
  id: string;
  parentId?: string | null;
  titleLocales: Record<string, string>;
  linkType: string;
  targetEntryId?: string | null;
  customUrl?: string | null;
  targetBlank: boolean;
  iconClass?: string | null;
  hierarchyPath?: string | null;
  sortOrder: number;
  isVisible: boolean;
  /** URL đã resolve theo route_slug/entry_slug thật (backend T20). */
  resolvedUrl?: string | null;
  children: MenuItemNode[];
}

/** Kết quả GET /api/menus */
export interface MenuTreeResponse {
  menu: Menu;
  items: MenuItemNode[];
}

/** Người dùng hệ thống (GET /api/users -> UserListItemDto). */
export interface UserRow {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  isSuperAdmin: boolean;
  isActive: boolean;
  lastLoginAt?: string | null;
  createdAt?: string | null;
}

/** Role RBAC (GET /api/rbac/roles -> RoleDto). */
export interface Role {
  id: string;
  siteId?: string | null;
  roleCode: string;
  roleName: string;
  description?: string | null;
}

/** GET /api/media/folders -> MediaFolderDto */
export interface MediaFolder {
  id: string;
  siteId: string;
  parentId?: string | null;
  folderName: string;
  folderPath: string;
  createdAt: string;
}

/** GET /api/media/assets -> MediaAssetDto */
export interface MediaAsset {
  id: string;
  siteId: string;
  folderId?: string | null;
  fileName: string;
  originalUrl: string;
  mimeType: string;
  fileExt: string;
  fileSizeBytes: number;
  width?: number | null;
  height?: number | null;
  thumbUrl?: string | null;
  webpUrl?: string | null;
  avifUrl?: string | null;
  focalPoint: string;
  altTextLocales: string;
  fileHash?: string | null;
  uploadedBy?: string | null;
  createdAt: string;
}

