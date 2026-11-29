/** 验证尺寸实测优先于迟到历史，并写入持久存储。 */
import { expect, test } from 'vitest'
import { createIndexedDBStore } from '@/capabilities/browser/indexedDB/store'
import { getElementSizeMemory } from './sizeMemory'

test('迟到历史不覆盖本次实测，尺寸写入 IndexedDB', async () => {
  const scope = `size-memory-test-${crypto.randomUUID()}`
  const memory = getElementSizeMemory(scope)
  memory.remember('row-a', 83)
  memory.restore({ 'row-a': 60, 'row-b': 40 })
  expect(memory.sizes).toEqual({ 'row-a': 83, 'row-b': 40 })
  const store = createIndexedDBStore<Record<string, number>>('uikit-element-size-memory', 'sizes')
  await expect.poll(async () => (await store.getItemsByPrefix([scope]))[0][0]).toEqual({ 'row-a': 83, 'row-b': 40 })
})
