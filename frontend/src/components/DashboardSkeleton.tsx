import { cn } from 'cn'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  BOARD_CLASS,
  COLUMN_CLASS,
  COLUMN_HEADER_CLASS,
  COLUMN_LIST_CLASS,
  RUNNER_BAR_CLASS,
} from './dashboard-layout'

const RUNNER_CARDS = ['w-24', 'w-28', 'w-20', 'w-32']
const COLUMNS = [
  { title: 'Queued', cards: ['w-3/5', 'w-2/5'] },
  { title: 'In progress', cards: ['w-1/2', 'w-3/5', 'w-2/5'] },
  { title: 'Completed', cards: ['w-2/5', 'w-3/5', 'w-1/2', 'w-1/3'] },
]

/** Raises the contrast of `Skeleton`, whose default color is hard to see on a card in dark mode. */
function Bar({ className }: { className: string }) {
  return <Skeleton className={cn('bg-foreground/12', className)} />
}

/** Renders the dashboard's layout with gray bars in place of the data. */
export function DashboardSkeleton() {
  return (
    // The delay prevents a flash of the skeleton when the data loads or the login screen appears
    // right away.
    <div className="flex min-h-0 flex-1 animate-in flex-col fill-mode-backwards delay-150 duration-300 fade-in">
      <p className="sr-only">Connecting…</p>
      <div aria-hidden="true" data-testid="dashboard-skeleton" className="contents">
        <div className={RUNNER_BAR_CLASS}>
          {RUNNER_CARDS.map((width) => (
            <Card key={width} size="sm" className="gap-1">
              <CardHeader className="gap-0">
                <Bar className={`my-0.5 h-3 ${width}`} />
                <Bar className="my-1 h-6.25 w-10 compact:h-5" />
              </CardHeader>
              <CardContent className="flex min-h-4 items-center">
                <Bar className="h-3 w-14" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className={BOARD_CLASS}>
          {COLUMNS.map(({ title, cards }) => (
            <div key={title} className={COLUMN_CLASS}>
              <div className={COLUMN_HEADER_CLASS}>
                <span className="text-sm font-medium">{title}</span>
                <Bar className="h-5 w-7 rounded-full" />
              </div>
              <div className={COLUMN_LIST_CLASS}>
                {cards.map((width) => (
                  <Card
                    key={width}
                    size="sm"
                    className="gap-2 compact:[--card-spacing:--spacing(1.5)]"
                  >
                    <CardHeader className="gap-1 compact:gap-y-0">
                      <Bar className={`my-0.5 h-4 ${width}`} />
                      <Bar className="my-0.5 h-3 w-3/4 compact:hidden" />
                    </CardHeader>
                    <CardContent className="compact:hidden">
                      <Bar className="my-1.5 h-1" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
