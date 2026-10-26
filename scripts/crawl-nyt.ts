// Builds data/cache/recipes.json from NYT Cooking.
//   pnpm crawl            discover, fetch what is not cached, normalize, report
//   pnpm crawl --offline  renormalize from the raw cache only (no network)
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { extractRecipeJsonLd, extractSearchHits, fetchHtml, HttpError, NYT_ORIGIN, type NytRecipeJsonLd, type SearchHit } from '../server/recipes/nyt.ts'
import { catalog } from '../server/catalog.ts'
import { normalizeCorpus } from '../server/recipes/normalize.ts'
import { RECIPES_PATH } from '../server/recipes/index.ts'

const CACHE = 'data/cache/nyt'
const SEARCH_CACHE = join(CACHE, 'search')
const CONCURRENCY = 3
const DELAY_MS = 350
const PAGES = 3

const QUERIES = [
  // proteins
  'chicken', 'chicken thighs', 'chicken breast', 'roast chicken', 'ground beef', 'steak', 'beef stew', 'pork chops',
  'pork tenderloin', 'sausage', 'lamb', 'ground turkey', 'meatballs', 'salmon', 'shrimp', 'cod', 'white fish', 'tuna',
  'scallops', 'mussels', 'tofu', 'tempeh', 'eggs dinner',
  // vegetarian mains and legumes
  'vegetarian', 'vegan', 'chickpeas', 'black beans', 'white beans', 'lentils', 'dal', 'cauliflower', 'sweet potato',
  'mushrooms', 'eggplant', 'butternut squash', 'zucchini', 'broccoli', 'kale', 'potatoes', 'cabbage',
  // formats
  'pasta', 'spaghetti', 'noodles', 'peanut noodles', 'ramen', 'fried rice', 'rice bowl', 'grain bowl', 'risotto',
  'gnocchi', 'sheet pan', 'sheet-pan dinner', 'one pot', 'skillet dinner', 'slow cooker', 'air fryer', 'stir fry',
  'soup', 'stew', 'chili', 'tacos', 'enchiladas', 'quesadillas', 'curry', 'coconut curry', 'braise', 'casserole',
  'burgers', 'frittata', 'shakshuka', 'dinner salad', 'weeknight', 'quick dinner', 'easy dinner', 'miso',
]

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T

// Runs `work` over items with a fixed number of polite workers.
async function pool<T>(items: T[], work: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++]!
      await work(item)
      await sleep(DELAY_MS + Math.random() * DELAY_MS)
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
}

async function discover(): Promise<SearchHit[]> {
  mkdirSync(SEARCH_CACHE, { recursive: true })
  const jobs = QUERIES.flatMap((q) => Array.from({ length: PAGES }, (_, i) => ({ q, page: i + 1 })))
  const hits = new Map<string, SearchHit>()
  let fetched = 0
  await pool(jobs, async ({ q, page }) => {
    const file = join(SEARCH_CACHE, `${q.replace(/\W+/g, '-')}-${page}.json`)
    let pageHits: SearchHit[]
    if (existsSync(file)) {
      pageHits = readJson<SearchHit[]>(file)
    } else {
      try {
        const html = await fetchHtml(`${NYT_ORIGIN}/search?q=${encodeURIComponent(q)}&page=${page}`)
        pageHits = extractSearchHits(html)
        writeFileSync(file, JSON.stringify(pageHits))
        fetched++
      } catch (err) {
        console.warn(`search "${q}" p${page}: ${(err as Error).message}`)
        return
      }
    }
    for (const h of pageHits) hits.set(h.id, h)
  })
  console.log(`discovery: ${jobs.length} search pages (${fetched} fetched), ${hits.size} unique recipes`)
  return [...hits.values()]
}

// Cache entry per recipe: the raw JSON-LD, or a tombstone so reruns skip dead pages.
type CacheEntry = { url: string; jsonLd: NytRecipeJsonLd } | { url: string; missing: string }

async function fetchRecipes(hits: SearchHit[]): Promise<void> {
  // The search card already shows the star average and time; skip what can't pass the filters.
  const wanted = hits.filter(
    (h) => (h.rating === null || h.rating >= 4) && (h.minutes === null || (h.minutes >= 10 && h.minutes <= 120)),
  )
  const todo = wanted.filter((h) => !existsSync(join(CACHE, `${h.id}.json`)))
  console.log(`fetch: ${wanted.length} pass card filters, ${todo.length} not cached`)
  let done = 0
  await pool(todo, async (h) => {
    const url = `${NYT_ORIGIN}${h.path}`
    let entry: CacheEntry
    try {
      const jsonLd = extractRecipeJsonLd(await fetchHtml(url))
      entry = jsonLd ? { url, jsonLd } : { url, missing: 'no Recipe JSON-LD' }
    } catch (err) {
      if (!(err instanceof HttpError && err.status === 404)) {
        console.warn(`${url}: ${(err as Error).message}`)
        return // transient: retry on the next run
      }
      entry = { url, missing: 'HTTP 404' }
    }
    writeFileSync(join(CACHE, `${h.id}.json`), JSON.stringify(entry))
    if (++done % 50 === 0) console.log(`  fetched ${done}/${todo.length}`)
  })
}

function loadCache(): { id: string; url: string; jsonLd: NytRecipeJsonLd }[] {
  return readdirSync(CACHE)
    .filter((f) => f.endsWith('.json'))
    .flatMap((f) => {
      const entry = readJson<CacheEntry>(join(CACHE, f))
      return 'jsonLd' in entry ? [{ id: f.replace('.json', ''), url: entry.url, jsonLd: entry.jsonLd }] : []
    })
}

async function main() {
  mkdirSync(CACHE, { recursive: true })
  if (!process.argv.includes('--offline')) await fetchRecipes(await discover())
  const raw = loadCache()
  const { recipes, report } = normalizeCorpus(raw, catalog)
  writeFileSync(RECIPES_PATH, JSON.stringify(recipes))
  console.log(`\nwrote ${recipes.length} recipes to ${RECIPES_PATH} (from ${raw.length} cached pages)\n`)
  console.log(report)
}

await main()
