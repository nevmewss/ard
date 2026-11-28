export const ownerOnlyPaths = ['/accounts', '/journal', '/stats']
export const buyerPath = '/settings'

export function homePath(account: { isBuyer?: true } | null): string {
  return account?.isBuyer ? buyerPath : '/products'
}
