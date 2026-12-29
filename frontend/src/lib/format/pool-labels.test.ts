import { describe, expect, it } from 'vitest'
import { poolLabels } from './pool-labels'

const linux = ['linux', 'x64']
const arm = ['arm64', 'linux']

describe('poolLabels', () => {
  it('uses the runner group', () => {
    expect(poolLabels([{ labels: linux, groupName: 'big-linux' }])).toEqual(['big-linux'])
  })

  // "Default" is GitHub's catch-all group, so it doesn't identify a pool.
  it.each([null, 'Default'])('uses the labels when the group is %j', (groupName) => {
    expect(poolLabels([{ labels: linux, groupName }])).toEqual(['linux, x64'])
  })

  it('adds the labels only to pools that share a group', () => {
    expect(
      poolLabels([
        { labels: linux, groupName: 'shared' },
        { labels: arm, groupName: 'shared' },
        { labels: ['gpu'], groupName: 'gpus' },
        { labels: ['macos'], groupName: 'Default' },
        { labels: ['windows'], groupName: 'Default' },
      ]),
    ).toEqual(['shared · linux, x64', 'shared · arm64, linux', 'gpus', 'macos', 'windows'])
  })
})
