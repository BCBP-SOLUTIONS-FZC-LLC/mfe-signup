declare const __ENVIRONMENT__: string
declare const __BUILD_VERSION__: string

declare module '*.css'
declare module '*.png' {
  const url: string
  export default url
}
