import type { RunnerPoolStats } from '@/lib/types/generated/RunnerPoolStats'

/**
 * Names each pool after its runner group, or after its labels when it has no group. Pools that
 * share a group get their labels too, to tell them apart.
 */
export function poolLabels(
  pools: readonly Pick<RunnerPoolStats, 'labels' | 'groupName'>[],
): string[] {
  // "Default" is GitHub's name for the group of every runner that isn't in a custom one.
  const groups = pools.map(({ groupName }) => (groupName === 'Default' ? null : groupName))

  return pools.map(({ labels }, index) => {
    const group = groups[index] ?? null
    if (group === null) return labels.join(', ')
    const isShared = groups.filter((other) => other === group).length > 1
    return isShared ? `${group} · ${labels.join(', ')}` : group
  })
}
