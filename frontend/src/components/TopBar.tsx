import { ConnectionIndicator } from './ConnectionIndicator'
import { IdentityChip } from './IdentityChip'
import { Logo } from './Logo'
import { Notices } from './Notices'
import { SettingsPopover } from './SettingsPopover'

export function TopBar() {
  return (
    <header className="flex min-h-12 shrink-0 items-center gap-3 border-b bg-card px-4 py-2">
      <Logo />
      <ConnectionIndicator />
      <Notices />
      <div className="ml-auto flex shrink-0 items-center gap-3">
        <IdentityChip />
        <SettingsPopover />
      </div>
    </header>
  )
}
