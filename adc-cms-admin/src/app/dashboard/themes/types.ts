/** Kiểu dữ liệu cho trang Quản lý Giao diện (khớp DTO backend .NET). */

/** POST /api/debug/lint-theme -> ThemeLintReport */
export interface ThemeLintIssue {
  code: string;
  severity: 'Warning' | 'Error';
  file?: string | null;
  line?: number | null;
  message: string;
}

export interface ThemeLintStats {
  totalFiles: number;
  htmlFiles: number;
  cssFiles: number;
  jsFiles: number;
  otherFiles: number;
}

export interface ThemeLintReport {
  isValid: boolean;
  errorCount: number;
  warningCount: number;
  stats: ThemeLintStats;
  issues: ThemeLintIssue[];
  rootFolder?: string;
}

/** POST /api/debug/import-theme -> 201 Created */
export interface ThemeImportResponse {
  status: string;
  themeId: string;
  templateId: string;
  themeCode: string;
  templateKey: string;
  templateType: string;
  rootFolder?: string;
  warningCount: number;
  warnings: ThemeLintIssue[];
  parsed: unknown;
}

/** POST /api/debug/generate-schema/{themeId} */
export interface GenerateSchemaResponse {
  status: string;
  themeId: string;
  templatesRead: number;
  contentTypes: unknown[];
  warnings: string[];
  persisted: unknown;
}

export interface ImportFormValues {
  themeCode: string;
  themeName: string;
  version: string;
  assetsBaseUrl: string;
}

/** GET /api/themes -> ThemeListItemDto */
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

export interface ThemeVariablesFormValues {
  primary_color: string;
  font_family: string;
}

export const FONT_FAMILY_OPTIONS = [
  { label: 'Inter', value: 'Inter' },
  { label: 'Roboto', value: 'Roboto' },
  { label: 'Open Sans', value: 'Open Sans' },
  { label: 'Be Vietnam Pro', value: 'Be Vietnam Pro' },
  { label: 'Montserrat', value: 'Montserrat' },
  { label: 'Poppins', value: 'Poppins' },
  { label: 'system-ui', value: 'system-ui' },
];
