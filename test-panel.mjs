import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const source = fs.readFileSync(new URL('./client.js', import.meta.url), 'utf8')
let plugin
let hookIndex = 0
let hooks = []
const React = {
  createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity).filter((value) => value != null) }),
  useState(initial) {
    const index = hookIndex++
    if (!(index in hooks)) hooks[index] = initial
    return [hooks[index], (value) => { hooks[index] = typeof value === 'function' ? value(hooks[index]) : value }]
  },
  useEffect() {},
  useMemo: (fn) => fn(),
  useCallback: (fn) => fn,
}
const context = {
  window: { __ModuleLoader__: { load({ factory }) { plugin = factory(() => React) } } },
  globalThis: {},
  document: { createElement: () => ({ dataset: {}, remove() {} }), head: { appendChild() {} } },
}
vm.runInNewContext(source, context, { filename: 'client.js' })
const api = context.globalThis.__DSH_X_TRENDS_TEST__
assert.ok(api, 'client exposes pure test API')
const regions = [
  { name: 'Worldwide', slug: '', items: [{ name: 'Maple', pos: 1 }, { name: 'GlobalOnly', pos: 2 }] },
  { name: '美国', slug: 'united-states', items: [{ name: 'Maple', pos: 5, zh: '枫叶' }, { name: 'Zebra', pos: 1 }] },
  { name: '日本', slug: 'japan', items: [{ name: 'Maple', pos: 2 }, { name: 'Alpha', pos: 1 }] },
  { name: '香港', slug: 'hong-kong', items: [{ name: 'Alpha', pos: 3 }, { name: 'Zebra', pos: 4 }] },
]
const names = (result) => Array.from(result.items, (item) => item.name)
const all = api.aggregateTrends(regions)
assert.equal(all.successRegions, 4)
assert.equal(all.allRawCount, 8)
assert.equal(all.allDistinctCount, 4)
assert.deepEqual(names(all), ['Alpha', 'Maple', 'Zebra', 'GlobalOnly'])
const maple = all.items.find((item) => item.name === 'Maple')
assert.equal(maple.coverage, 2, 'Worldwide is excluded from country coverage')
assert.deepEqual(Array.from(maple.regions, (region) => region.key), ['worldwide', 'japan', 'united-states'])
assert.deepEqual(names(api.aggregateTrends(regions, { region: 'worldwide' })), ['Maple', 'GlobalOnly'])
assert.deepEqual(names(api.aggregateTrends(regions, { region: 'united-states' })), ['Maple', 'Zebra'])
assert.deepEqual(names(api.aggregateTrends(regions, { query: '香港' })), ['Alpha', 'Zebra'])
assert.deepEqual(names(api.aggregateTrends(regions, { query: '枫叶' })), ['Maple'])
assert.deepEqual(names(api.aggregateTrends(regions, { query: 'MAPLE' })), ['Maple'])
assert.equal(api.getRegionKey({ slug: '' }), 'worldwide')
assert.equal(api.getXSearchUrl('猫 & café'), 'https://x.com/search?q=%E7%8C%AB%20%26%20caf%C3%A9&src=trend_click')
assert.equal(api.getSourceUrl({ url: 'https://getdaytrends.com/source' }), 'https://getdaytrends.com/source')
const hundred = Array.from({ length: 123 }, (_, index) => ({ name: `term-${index}`, pos: index + 1, url: 'https://getdaytrends.com/source' }))
const paged = api.paginate(hundred, 2)
assert.equal(paged.page, 2)
assert.equal(paged.pageCount, 3)
assert.equal(paged.items.length, 23)
assert.equal(paged.items[0].name, 'term-100')
assert.equal(api.paginate(hundred, 999).page, 2)
assert.equal(api.paginate([], 999).page, 0)

// Capture the same PanelView registered with the DSH slot; exercise its controls.
let PanelView
plugin.apply({
  slots: {
    inject(name, callback) { callback(); return () => {} },
    register(slot, component) { if (slot.name === 'main') PanelView = component; return () => {} },
  },
  effect() {},
})
const walk = (node) => typeof node === 'object' && node ? [node, ...node.children.flatMap(walk)] : []
const render = () => { hookIndex = 0; return walk(PanelView()) }
hooks = [{ state: { regions: [{ slug: 'japan', name: '日本', items: hundred }] } }]
let tree = render()
const rowCount = () => tree.filter((node) => node.props.className === 'xt-row').length
assert.equal(rowCount(), 50)
const regionField = tree.find((node) => typeof node.type === 'function' && Array.isArray(node.props.options) && node.props.value === 'all')
assert.ok(regionField, 'panel renders the region selector')
const regionTree = walk(regionField.type(regionField.props))
const regionTrigger = regionTree.find((node) => node.props['aria-label'] === '地区筛选')
assert.equal(regionTrigger.props['aria-expanded'], 'false')
assert.equal(regionTree.find((node) => node.props.className === 'xt-drop-label').children[0], '全部地区（聚合）')
assert.equal(tree.find((node) => node.type === 'a').props.href, api.getXSearchUrl('term-0'))
tree.find((node) => node.props['aria-label'] === '下一页').props.onClick()
tree = render()
assert.equal(rowCount(), 50)
assert.equal(tree.find((node) => node.type === 'a').props.href, api.getXSearchUrl('term-50'))
tree.find((node) => node.props['aria-label'] === '下一页').props.onClick()
tree = render()
assert.equal(rowCount(), 23)
tree.find((node) => node.type === 'input').props.onChange({ target: { value: 'term-122' } })
tree = render()
assert.equal(rowCount(), 1, 'search clamps a stale page immediately')
assert.equal(tree.find((node) => node.type === 'a').props.href, api.getXSearchUrl('term-122'))
console.log('test-panel: aggregation, search, region filters, sorting, paging, slot integration and X/source links passed')
