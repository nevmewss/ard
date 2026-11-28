import type {
  AdminSectionsList,
  AdminSectionsProblem,
  AdminSectionsResponse,
  AdminSiteSections,
} from '@limans/contracts/admin-sections'

type Saved<T> = { ok: true; value: T } | { ok: false; problem: AdminSectionsProblem | null; section?: string }

export function useAdminSections() {
  const api = useAdminApi()

  async function call<T>(path: string, method: 'GET' | 'PUT' | 'POST', body?: unknown): Promise<Saved<T>> {
    try {
      const response = await api<AdminSectionsResponse>(path, { method, body: body as Record<string, unknown> })
      if ('error' in response) {
        return { ok: false, problem: null }
      }
      return { ok: true, value: response as T }
    } catch (error) {
      const data = (error as { data?: AdminSectionsResponse }).data
      if (data && 'error' in data && data.error === 'invalid_sections') {
        return { ok: false, problem: data.problem, section: data.section }
      }
      return { ok: false, problem: null }
    }
  }

  return {
    load: () => call<AdminSectionsList>('/sections', 'GET'),
    save: (site: AdminSiteSections) => call<AdminSectionsList>('/sections', 'PUT', site),
    create: (slug: string, title: string) => call<AdminSectionsList>('/sections', 'POST', { slug, title }),
    prune: (section: string) => call<{ removed: number; skus: string[] }>('/sections/prune', 'POST', { section }),
  }
}
