import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assetBlob, preloadAssets } from '../src/sceneAssets.ts'

test('Play reuses finished and in-flight files and stops scheduling speculative downloads', async t => {
  const urls = Array.from({ length: 7 }, (_, i) => new URL('https://example.test/' + i))
  const menu = new AbortController()
  const started = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const requests: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: URL, options: RequestInit) => {
    requests.push(url.href)
    if (requests.length === 5) started.resolve()
    if (options.priority === 'low' && url !== urls[0]) await release.promise
    return new Response(url.href)
  })
  const warm = preloadAssets(urls, menu.signal)
  await started.promise
  menu.abort()
  const playing = Promise.all(urls.map(assetBlob))
  release.resolve()
  await warm
  const files = await playing
  assert.deepEqual(await Promise.all(files.map(file => file.text())), urls.map(url => url.href))
  assert.equal(requests.length, urls.length)
})

test('an unsuccessful background fetch can be retried on demand', async t => {
  const url = new URL('https://example.test/model.glb')
  const fetch = t.mock.method(globalThis, 'fetch', async (_: URL, options: RequestInit) =>
    options.priority === 'low' ? new Response('', { status: 503 }) : new Response('model'))
  await preloadAssets([url], new AbortController().signal)
  assert.equal(await (await assetBlob(url)).text(), 'model')
  assert.equal(fetch.mock.callCount(), 2)
})
