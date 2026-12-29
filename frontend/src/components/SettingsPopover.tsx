import { SettingsIcon } from 'lucide-react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { THEMES, type Theme, uiStore } from '@/lib/stores/ui'

const SWATCH: Record<Theme, string> = {
  warm: 'bg-[oklch(55%_0.15_70)]',
  radar: 'bg-[oklch(55%_0.15_155)]',
  violet: 'bg-[oklch(55%_0.15_280)]',
  pink: 'bg-[oklch(55%_0.15_310)]',
}

export function SettingsPopover() {
  const { theme, mode, density } = useStore(
    uiStore,
    useShallow((s) => ({ theme: s.theme, mode: s.mode, density: s.density })),
  )

  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="icon" aria-label="Settings" />}>
        <SettingsIcon />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="font-medium">Theme</span>
          <ToggleGroup
            aria-label="Select theme"
            size="sm"
            value={[theme]}
            onValueChange={([next]) => {
              // Pressing the active theme turns it off, which leaves nothing selected.
              if (next !== undefined) uiStore.setState({ theme: next as Theme })
            }}
          >
            {THEMES.map((name) => (
              <ToggleGroupItem key={name} value={name} aria-label={name}>
                <span className={`size-4 rounded-full ${SWATCH[name]}`} />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-medium">Light mode</span>
          <Switch
            aria-label="Toggle light mode"
            checked={mode === 'light'}
            onCheckedChange={() => uiStore.getState().toggleMode()}
          />
        </div>
        <div className="flex items-center justify-between">
          <span className="font-medium">Compact</span>
          <Switch
            aria-label="Toggle compact density"
            checked={density === 'compact'}
            onCheckedChange={() => uiStore.getState().toggleDensity()}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
