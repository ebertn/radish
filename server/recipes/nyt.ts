// Fetching and extracting NYT Cooking pages. No parsing into the domain here; see normalize.ts.

export const NYT_ORIGIN = 'https://cooking.nytimes.com'
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36'

// The subset of the schema.org Recipe JSON-LD that NYT publishes and we read.
export interface NytImage {
  url?: string
  contentUrl?: string
  '@id'?: string
}
export interface NytRecipeJsonLd {
  '@type': 'Recipe'
  name?: string
  image?: NytImage[] | NytImage | string
  aggregateRating?: { ratingValue?: number | string; ratingCount?: number | string }
  recipeYield?: string | number | (string | number)[]
  totalTime?: string
  prepTime?: string // ISO 8601 duration; NYT omits prep and cook on about a quarter of recent recipes
  cookTime?: string
  datePublished?: string // ISO timestamp
  recipeCuisine?: string
  recipeCategory?: string
  description?: string
  keywords?: string
  recipeIngredient?: string[]
  recipeInstructions?: ({ '@type'?: string; text?: string } | string)[]
  // "29.8 grams" ("586.4 milligrams" for sodium), per serving
  nutrition?: { calories?: string; proteinContent?: string; carbohydrateContent?: string; fatContent?: string; fiberContent?: string; saturatedFatContent?: string; sodiumContent?: string }
  mainEntityOfPage?: { '@id'?: string }
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
  ) {
    super(`HTTP ${status} for ${url}`)
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// GET with a desktop browser UA. fetch follows redirects and decodes gzip itself.
// Retries network errors, 429 and 5xx with exponential backoff; 4xx other than 429 fail fast.
export async function fetchHtml(url: string, retries = 4): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
        },
      })
      if (res.ok) return await res.text()
      const retryable = res.status === 429 || res.status >= 500
      if (!retryable || attempt >= retries) throw new HttpError(res.status, url)
    } catch (err) {
      if (err instanceof HttpError || attempt >= retries) throw err
    }
    await sleep(1000 * 2 ** attempt + Math.random() * 500)
  }
}

const LD_JSON = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g

export function extractRecipeJsonLd(html: string): NytRecipeJsonLd | null {
  for (const match of html.matchAll(LD_JSON)) {
    let data: unknown
    try {
      data = JSON.parse(match[1]!)
    } catch {
      continue
    }
    const candidates = Array.isArray(data) ? data : [data, ...((data as { '@graph'?: unknown[] })['@graph'] ?? [])]
    for (const c of candidates) {
      if (c && typeof c === 'object' && (c as { '@type'?: unknown })['@type'] === 'Recipe') return c as NytRecipeJsonLd
    }
  }
  return null
}

export interface SearchHit {
  id: string
  path: string // "/recipes/1017518-panzanella"
  rating: number | null // search card average, when present
  minutes: number | null // search card time, when present
}

interface NextSearchResult {
  type?: string
  url?: string
  time?: string
  ratings?: { avgRating?: number }
}

// Recipe links from a search page: card data from __NEXT_DATA__ when present, plus any bare links.
export function extractSearchHits(html: string): SearchHit[] {
  const hits = new Map<string, SearchHit>()
  const next = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
  if (next) {
    try {
      const results: NextSearchResult[] = JSON.parse(next[1]!)?.props?.pageProps?.results ?? []
      for (const r of results) {
        const m = r.type === 'recipe' ? r.url?.match(/^\/recipes\/(\d+)-[\w-]+/) : null
        if (!m) continue
        hits.set(m[1]!, {
          id: m[1]!,
          path: m[0],
          rating: r.ratings?.avgRating ?? null,
          minutes: r.time ? cardMinutes(r.time) : null,
        })
      }
    } catch {
      // fall through to bare links
    }
  }
  for (const m of html.matchAll(/\/recipes\/(\d+)-[a-z0-9-]+/g)) {
    if (!hits.has(m[1]!)) hits.set(m[1]!, { id: m[1]!, path: m[0], rating: null, minutes: null })
  }
  return [...hits.values()]
}

// "1 hour 20 minutes" -> 80
function cardMinutes(text: string): number | null {
  const h = text.match(/(\d+)\s*hours?/)
  const m = text.match(/(\d+)\s*min/)
  if (!h && !m) return null
  return Number(h?.[1] ?? 0) * 60 + Number(m?.[1] ?? 0)
}
