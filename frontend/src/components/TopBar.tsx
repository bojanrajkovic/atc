import { Separator } from '@/components/ui/separator'
import { ConnectionIndicator } from './ConnectionIndicator'
import { IdentityChip } from './IdentityChip'
import { Logo } from './Logo'
import { RunnerBar } from './RunnerBar'
import { SettingsPopover } from './SettingsPopover'

/**
 * Shows everything in one row from `md` up. On narrower screens, the runner pools are on their own
 * row.
 */
export function TopBar() {
  return (
    <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b bg-card px-4 py-2 md:flex-nowrap">
      <Logo />
      <Separator orientation="vertical" className="hidden md:block" />
      <div
        data-runner-bar
        className="order-last min-w-0 flex-1 basis-full overflow-x-auto p-0.5 md:order-none md:basis-0"
      >
        <RunnerBar />
      </div>
      <ConnectionIndicator />
      <div className="ml-auto flex shrink-0 items-center gap-3">
        <IdentityChip />
        <SettingsPopover />
      </div>
    </header>
  )
}
