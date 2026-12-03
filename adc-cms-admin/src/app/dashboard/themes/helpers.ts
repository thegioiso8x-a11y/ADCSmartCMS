import type { ThemeLintIssue, ThemeLintStats, ThemeLintReport, ThemeListItem } from './types';

/** Chuẩn hóa response lint về ThemeLintReport an toàn. */
export function toLintReport(data: unknown): ThemeLintReport | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;

  const issuesRaw = obj.issues;
  const issues: ThemeLintIssue[] = Array.isArray(issuesRaw)
    ? issuesRaw
        .filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === 'object')
        .map((i) => ({
          code: typeof i.code === 'string' ? i.code : '',
          severity: i.severity === 'Error' ? 'Error' : 'Warning',
          file: typeof i.file === 'string' ? i.file : null,
          line: typeof i.line === 'number' ? i.line : null,
          message: typeof i.message === 'string' ? i.message : '',
        }))
    : [];

  const statsRaw = obj.stats;
  const stats: ThemeLintStats =
    statsRaw && typeof statsRaw === 'object'
      ? {
          totalFiles: Number((statsRaw as Record<string, unknown>).totalFiles ?? 0),
          htmlFiles: Number((statsRaw as Record<string, unknown>).htmlFiles ?? 0),
          cssFiles: Number((statsRaw as Record<string, unknown>).cssFiles ?? 0),
          jsFiles: Number((statsRaw as Record<string, unknown>).jsFiles ?? 0),
          otherFiles: Number((statsRaw as Record<string, unknown>).otherFiles ?? 0),
        }
      : { totalFiles: 0, htmlFiles: 0, cssFiles: 0, jsFiles: 0, otherFiles: 0 };

  return {
    isValid: obj.isValid === true,
    errorCount: Number(obj.errorCount ?? 0),
    warningCount: Number(obj.warningCount ?? 0),
    stats,
    issues,
    rootFolder: typeof obj.rootFolder === 'string' ? obj.rootFolder : '',
  };
}

/** Parse an toàn chuỗi JSON object -> Record. */
export function parseVariables(raw?: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/** Chuẩn hóa response danh sách theme về ThemeListItem[] an toàn. */
export function toThemeArray(data: unknown): ThemeListItem[] {
  if (Array.isArray(data)) return data as ThemeListItem[];
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    for (const key of ['items', 'themes', 'data', 'result']) {
      const v = obj[key];
      if (Array.isArray(v)) return v as ThemeListItem[];
    }
  }
  return [];
}
