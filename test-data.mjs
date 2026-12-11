import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {parseTrends,fetchRegion,renderMarkdown} from './index.js'
const html=await readFile(new URL('./fixture-us.html',import.meta.url),'utf8')
const items=parseTrends(html,'united-states')
assert.equal(items.length,50)
assert.equal(items.at(-1).pos,50)
assert.ok(items.every(i=>i.xUrl.startsWith('https://x.com/search?q=')&&i.sourceUrl.startsWith('https://getdaytrends.com/')))
const actualFetch=globalThis.fetch
try {
 globalThis.fetch=async()=>({ok:true,text:async()=>html})
 const full=await fetchRegion({slug:'united-states',name:'美国'},{count:0,retries:0,timeoutMs:1000})
 assert.equal(full.items.length,50)
 const limited=await fetchRegion({slug:'united-states',name:'美国'},{count:10,retries:0,timeoutMs:1000})
 assert.equal(limited.items.length,10)
 const md=renderMarkdown({date:'test',updatedAt:new Date().toISOString(),regions:[full]})
 assert.ok(md.includes('https://x.com/search?q='))
 assert.ok(md.includes('[来源](https://getdaytrends.com/'))
} finally {globalThis.fetch=actualFetch}
console.log('test-data: live 50-row fixture, collapsed rows, unlimited fetch, optional cap, X/source Markdown links passed')
