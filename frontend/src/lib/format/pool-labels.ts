import type { RunnerPoolStats } from '@/lib/types/generated/RunnerPoolStats'

/**
 * Names each pool after its runner group, or after its labels when it has no group. When pools
 * share a group, their names also include the labels.
 */
export function poolLabels(
  pools: readonly Pick<RunnerPoolStats, 'labels' | 'groupName'>[],
): string[] {
  // GitHub puts every runner without a custom group in "Default".
  const groups = pools.map(({ groupName }) => (groupName === 'Default' ? null : groupName))

  return pools.map(({ labels }, index) => {
    const group = groups[index] ?? null
    if (group === null) return labels.join(', ')
    const isShared = groups.filter((other) => other === group).length > 1
    return isShared ? `${group} · ${labels.join(', ')}` : group
  })
}
