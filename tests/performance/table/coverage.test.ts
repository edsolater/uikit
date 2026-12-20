/** 可见区两端都要命中原格，保留仅露出一个像素的轨道。 */
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { trackCenters, visibleTrackCenter } from './coverage'

test('首尾各露出一个像素时，整数采样点落在各自的轨道内', () => {
  assert.deepEqual(trackCenters('96px 96px 96px 96px', -81, 110, 208), [
    { index: 1, center: 110 }, { index: 2, center: 159 }, { index: 3, center: 207 },
  ])
  assert.deepEqual(trackCenters('46px 46px', -31, 60, 400), [{ index: 1, center: 60 }])
  assert.deepEqual(trackCenters('10px 10px', 0.2, 10, 11.2), [{ index: 1, center: 11 }])
  assert.equal(visibleTrackCenter(10.2, 11.2, 10, 14), 11)
  assert.equal(visibleTrackCenter(10.2, 11.2, 10.5, 14), undefined)
})
