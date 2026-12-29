import { defaultFilter } from 'cmdk'
import type { ReactNode } from 'react'
import { useStore } from 'zustand'
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/components/ui/command'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { useColumns } from '@/hooks/use-columns'
import { useRunnerPools } from '@/hooks/use-runner-pools'
import { poolKey } from '@/lib/filters/pool'
import { highlightParts } from '@/lib/format/highlight'
import { resolveJobStatusKey, resolveStatusKey, statusStyle } from '@/lib/format/status-key'
import { connectionStore } from '@/lib/stores/connection'
import { paletteStore } from '@/lib/stores/palette'
import { currentJobsByRun, runStore } from '@/lib/stores/runs'
import { THEMES, uiStore } from '@/lib/stores/ui'
import type { RunnerPoolStats } from '@/lib/types/generated/RunnerPoolStats'
import type { WorkflowRun } from '@/lib/types/generated/WorkflowRun'
import { StatusIcon } from './StatusIcon'

// Without a query, each section shows only this many items. A search shows every match.
const BROWSE_LIMIT = 5

function closeAfter(action: () => void): () => void {
  return () => {
    action()
    paletteStore.getState().close()
  }
}

function RunItem({ run, section }: { run: WorkflowRun; section: 'recent' | 'runs' }) {
  const statusKey = resolveStatusKey(run)
  return (
    <CommandItem
      // One run can be in both sections, and cmdk needs unique values.
      value={`${section}-${run.id}`}
      onSelect={closeAfter(() => {
        uiStore.getState().openRun(run.id)
        paletteStore.getState().recordRunVisit(run.id)
      })}
      style={statusStyle(statusKey)}
    >
      <StatusIcon value={statusKey} />
      <span className="truncate">{run.displayTitle}</span>
      <CommandShortcut className="max-w-1/2 shrink-0 truncate tracking-normal">
        {run.repo}
        {run.branch && ` · ${run.branch}`}
      </CommandShortcut>
    </CommandItem>
  )
}

function PoolItem({ pool, query }: { pool: RunnerPoolStats; query: string }) {
  const key = poolKey(pool.labels)
  return (
    <CommandItem
      value={`pool-${key}`}
      data-query-active={query.trim() !== '' || undefined}
      onSelect={closeAfter(() => uiStore.setState({ activePoolFilter: key }))}
    >
      <span aria-hidden="true">⊞</span>
      {/* Long labels wrap only when there's a search query or the pool is selected. */}
      <span className="labels truncate group-data-query-active/command-item:whitespace-normal group-data-selected/command-item:whitespace-normal">
        {highlightParts(pool.labels.join(' · '), query).map(({ text, isMatch }, index) =>
          isMatch ? (
            <mark
              // biome-ignore lint/suspicious/noArrayIndexKey: the parts have no state
              key={index}
              className="bg-(--mark) text-inherit underline decoration-(--mark-underline) decoration-2 underline-offset-2"
            >
              {text}
            </mark>
          ) : (
            text
          ),
        )}
      </span>
      <CommandShortcut className="shrink-0 tracking-normal">
        {pool.running} running · {pool.queued} queued
      </CommandShortcut>
    </CommandItem>
  )
}

function ActionItem({
  label,
  keys = [],
  onSelect,
}: {
  label: string
  keys?: readonly string[]
  onSelect: () => void
}) {
  return (
    <CommandItem value={label} onSelect={onSelect}>
      {label}
      <CommandShortcut className="flex gap-1 tracking-normal">
        {keys.map((key) => (
          <Kbd key={key}>{key}</Kbd>
        ))}
      </CommandShortcut>
    </CommandItem>
  )
}

/** Renders a heading and its items. Returns null when there are no items. */
function Section({ heading, children }: { heading: string; children: readonly ReactNode[] }) {
  if (children.length === 0) return null
  return <CommandGroup heading={heading}>{children}</CommandGroup>
}

function ThemeList() {
  return (
    <CommandGroup heading="Switch theme">
      {THEMES.map((theme) => (
        <ActionItem
          key={theme}
          label={theme.charAt(0).toUpperCase() + theme.slice(1)}
          onSelect={closeAfter(() => uiStore.setState({ theme }))}
        />
      ))}
    </CommandGroup>
  )
}

function Results({ query }: { query: string }) {
  const runsById = useStore(runStore, (s) => s.runs)
  const jobsByRun = useStore(runStore, (s) => s.jobsByRun)
  const recentRunIds = useStore(paletteStore, (s) => s.recentRunIds)
  const isFiltered = useStore(uiStore, (s) => s.activePoolFilter !== null)
  const isPanelOpen = useStore(uiStore, (s) => s.selectedRunId !== null)
  const columns = useColumns()
  const allPools = useRunnerPools()

  function search<T>(items: readonly T[], ...textOf: ((item: T) => string)[]): readonly T[] {
    if (query === '') return items.slice(0, BROWSE_LIMIT)
    return items.filter((item) => textOf.some((text) => defaultFilter(text(item), query) > 0))
  }

  const recent = search(
    recentRunIds.flatMap((id) => runsById.get(id) ?? []),
    (run) => run.displayTitle,
  )
  const runs = search(columns.flat(), (run) => run.displayTitle)
  const jobs = search(
    [...currentJobsByRun({ runs: runsById, jobsByRun })].flatMap(([runId, runJobs]) => {
      const run = runsById.get(runId)
      return run === undefined ? [] : runJobs.map((job) => ({ job, run }))
    }),
    ({ job }) => job.name,
    ({ run }) => run.displayTitle,
  )
  const pools = search(allPools, (pool) => pool.labels.join(' '))

  return (
    <>
      {/* cmdk's own empty message never shows, because the commands are always listed. */}
      {[recent, runs, jobs, pools].every((items) => items.length === 0) && query !== '' && (
        <p className="py-6 text-center text-sm">Nothing in flight matching “{query}”.</p>
      )}
      <Section heading="Recent">
        {recent.map((run) => (
          <RunItem key={run.id} run={run} section="recent" />
        ))}
      </Section>
      <Section heading="Runs">
        {runs.map((run) => (
          <RunItem key={run.id} run={run} section="runs" />
        ))}
      </Section>
      <Section heading="Jobs">
        {jobs.map(({ job, run }) => (
          <CommandItem
            key={job.id}
            value={`job-${job.id}`}
            onSelect={closeAfter(() => uiStore.getState().openRun(run.id, job.id))}
            style={statusStyle(resolveJobStatusKey(job))}
          >
            <StatusIcon value={resolveJobStatusKey(job)} />
            <span className="truncate">{job.name}</span>
            <CommandShortcut className="max-w-1/2 shrink-0 truncate tracking-normal">
              in {run.displayTitle}
            </CommandShortcut>
          </CommandItem>
        ))}
      </Section>
      <Section heading="Runner Pools">
        {pools.map((pool) => (
          <PoolItem key={poolKey(pool.labels)} pool={pool} query={query} />
        ))}
      </Section>
      <CommandGroup heading="Commands">
        <ActionItem
          label="Switch theme…"
          onSelect={() => paletteStore.getState().enterSubmenu('theme')}
        />
        <ActionItem
          label="Toggle dark mode"
          keys={['⌘', 'D']}
          onSelect={closeAfter(uiStore.getState().toggleMode)}
        />
        <ActionItem
          label="Toggle compact density"
          keys={['⌘', '\\']}
          onSelect={closeAfter(uiStore.getState().toggleDensity)}
        />
        {isFiltered && (
          <ActionItem
            label="Clear pool filter"
            onSelect={closeAfter(() => uiStore.setState({ activePoolFilter: null }))}
          />
        )}
        {isPanelOpen && (
          <ActionItem
            label="Close detail panel"
            keys={['Esc']}
            onSelect={closeAfter(() => uiStore.setState({ selectedRunId: null }))}
          />
        )}
        <ActionItem
          label="Reconnect"
          onSelect={closeAfter(connectionStore.getState().requestReconnect)}
        />
      </CommandGroup>
    </>
  )
}

export function CommandPalette() {
  const isOpen = useStore(paletteStore, (s) => s.paletteOpen)
  const query = useStore(paletteStore, (s) => s.paletteQuery)
  const subMenu = useStore(paletteStore, (s) => s.subMenu)

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open, { reason, cancel }) => {
        if (open) return
        if (reason === 'escape-key' && subMenu !== null) {
          cancel()
          paletteStore.getState().exitSubmenu()
        } else {
          paletteStore.getState().close()
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="top-1/4 translate-y-0 p-0 sm:max-w-2xl"
        // When the panel is open, this focuses its first button. Otherwise it returns null, and
        // Base UI restores the previous focus.
        finalFocus={() =>
          document.querySelector<HTMLElement>('[data-slot="sheet-content"][data-open] button')
        }
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Command palette</DialogTitle>
          <DialogDescription>Search runs, jobs, pools, and commands</DialogDescription>
        </DialogHeader>
        {/* cmdk's own filter would reorder the sections by score, so ATC filters the items. */}
        <Command shouldFilter={false}>
          <CommandInput
            value={query}
            onValueChange={paletteStore.getState().setQuery}
            placeholder="Search runs, jobs, pools, commands…"
          />
          <CommandList className="max-h-[28rem]">
            {subMenu === 'theme' ? <ThemeList /> : <Results query={query} />}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
