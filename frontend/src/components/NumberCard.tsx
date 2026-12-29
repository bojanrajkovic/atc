import { cn } from 'cn'
import type { ComponentProps, ReactNode } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

interface NumberCardProps extends ComponentProps<typeof Card> {
  label: string
  value: ReactNode
  badge?: ReactNode
}

/** Shows a number large enough to read from across a room. The children go under the number. */
export function NumberCard({
  label,
  value,
  badge,
  className,
  children,
  ...props
}: NumberCardProps) {
  return (
    <Card size="sm" role="group" aria-label={label} {...props} className={cn('gap-1', className)}>
      <CardHeader className="gap-0">
        <CardDescription title={label} className="truncate text-xs">
          {label}
        </CardDescription>
        <CardTitle className="flex items-center justify-between gap-2 group-data-[size=sm]/card:text-2xl compact:group-data-[size=sm]/card:text-lg">
          <span className="font-semibold tabular-nums">{value}</span>
          {badge}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex min-h-4 items-center text-xs text-muted-foreground">
        {children}
      </CardContent>
    </Card>
  )
}
