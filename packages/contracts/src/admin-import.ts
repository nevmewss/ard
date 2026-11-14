import type { ImportChange, ImportColumnError, ImportRowError } from '@limans/domain/admin-import'

export type ImportPreview = {
  fileErrors: ImportColumnError[]
  errors: ImportRowError[]
  errorsTotal: number
  updates: { row: number; sku: string; title: string; changes: ImportChange[] }[]
  creates: {
    row: number
    sku: string
    title: string
    replacesDeleted: boolean
    opencart: true | null
  }[]
  unchanged: number
  blank: number
  absentFromFile: number
  newBrands: string[]
  newGroups: string[]
  token: string | null
}

export type ImportFileError =
  | { error: 'invalid_request' }
  | { error: 'too_large'; limit: number }
  | { error: 'too_many_rows'; limit: number; rows: number }
  | { error: 'unsupported_file'; reason: 'xls' | 'not_utf8' | 'unreadable' }
  | { error: 'unauthorized' }
  | { error: 'owners_only' }
  | { error: 'internal' }

export type ImportPreviewResponse = { preview: ImportPreview } | ImportFileError

export type ImportApplyResponse = { updated: number; created: number } | { error: 'preview_stale' } | ImportFileError

export type ProductExportError =
  | { error: 'invalid_request' }
  | { error: 'too_many_rows'; limit: number; total: number }
  | { error: 'unauthorized' }
  | { error: 'internal' }
