import type { Resource } from 'mdast'
import { defineMdastPlugin, type MdastPluginDefinition } from 'satteri'

/**
 * A specification on how to rewrite a string. This can either be a string template with
 * `%s` or an arbitrary function taking a string and returning a new string.
 *
 * For example, this transforms Wikipedia page titles into Wikipedia links:
 *
 * ```ts
 * "https://en.wikipedia.org/wiki/%s"
 * ```
 *
 * This transforms a bare number into RFC links, but also transforms `std<number>`
 * into standard RFC links, and `bcp<number>` into best current practice RFC links.
 *
 * ```ts
 * (url) => {
 *   if (url.startsWith('std') || url.startsWith('bcp'))
 *     return `https://tools.ietf.org/html/${url}`
 *   else
 *     return `https://tools.ietf.org/html/rfc${url}`
 * }
 * ```
 */
export type RewriteRule = string | ((input: string) => string)

export interface FullProtocolHandler {
  /**
   * How to rewrite a custom URL into a navigable URL.
   *
   * The input is the custom URL with the protocol chopped off.
   */
  url: RewriteRule

  /**
   * Optionally generate a default title for the link. If you do not specify a default title rule,
   * then the default title is the custom URL itself (_not_ the rewritten navigable URL). You can
   * pass an empty string `""` to disable the default title.
   *
   * The input is the custom URL with the protocol chopped off.
   */
  title?: RewriteRule
}

/**
 * Specification for how to handle a custom protocol. This can be either:
 * - a {@link RewriteRule} which just takes the custom URL (with the protocol chopped off) and returns a navigable URL, or
 * - a {@link FullProtocolHandler} which can also specify a title.
 */
export type ProtocolHandler = RewriteRule | FullProtocolHandler

/**
 * Options for the plugin.
 */
export interface Options {
  /**
   * Specify custom URL protocols to transform. The key is the protocol name *without* the colon,
   * and the value is its corresponding {@link ProtocolHandler}.
   */
  protocols: Record<string, ProtocolHandler>
}

function normalizeHandler(handler: ProtocolHandler): FullProtocolHandler {
  if (typeof handler === 'object' && 'url' in handler) return handler
  return { url: handler }
}

function rewrite(rewriter: RewriteRule, input: string): string {
  if (typeof rewriter === 'function') return rewriter(input)
  return rewriter.replace('%s', input)
}

const rewriteUrl =
  <T extends Resource>({ protocols }: Options) =>
  (node: T): T | undefined => {
    const [protocol] = node.url.split(':')
    const entry = protocols[protocol]
    if (entry == null) return
    const impl = normalizeHandler(entry)

    const body = node.url.slice(protocol.length + 1)
    return {
      ...node,
      url: URL.parse(rewrite(impl.url, body))?.href ?? node.url,
      title: node.title ?? (impl.title ? rewrite(impl.title, body) : node.url),
    }
  }

/**
 * This is the entrypoint of the plugin. For more information, refer to the
 * {@link satteri-custom-protocols | module-level documentation}.
 *
 * @param opts configures this plugin.
 */
export default (opts: Options): MdastPluginDefinition =>
  defineMdastPlugin({
    name: 'custom-protocols',
    link: rewriteUrl(opts),
    definition: rewriteUrl(opts),
  })
