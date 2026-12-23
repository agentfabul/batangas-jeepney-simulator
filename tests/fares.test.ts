import { expect, it } from 'vitest'
import { handOver } from '../src/game/passengers/fares.ts'

it('shows whole bills covering the cash a passenger hands over', () => {
  expect(handOver(20)).toEqual([20])
  expect(handOver(100)).toEqual([100])
  expect(handOver(70)).toEqual([50, 20])
})
