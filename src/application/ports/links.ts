export interface ExternalLinks {
  signIn(): string
  workspace(slug: string): string
  terms(version: string | undefined): string | undefined
  privacy(): string | undefined
  help(): string | undefined
}
