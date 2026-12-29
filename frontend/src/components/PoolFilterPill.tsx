import { XIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { PoolKey } from '@/lib/filters/pool'
import { uiStore } from '@/lib/stores/ui'

export function PoolFilterPill({ filter }: { filter: PoolKey }) {
  return (
    <Badge variant="secondary" className="pool-filter-pill h-8 max-w-full gap-2 pr-1 pl-3">
      <span className="text-muted-foreground">Filtering by</span>
      <span className="labels truncate font-mono">{filter.split('|').join(' · ')}</span>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Clear pool filter"
        className="rounded-full"
        onClick={() => uiStore.setState({ activePoolFilter: null })}
      >
        <XIcon />
      </Button>
    </Badge>
  )
}
