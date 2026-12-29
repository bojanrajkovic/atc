// The dashboard and its skeleton share these classes, so the layout stays
// in place when the data loads.

/**
 * The runner cards scroll sideways on a phone and wrap on wider screens. The height limit leaves
 * room for the board when there are many pools or the window is short.
 */
export const RUNNER_BAR_CLASS =
  'thin-scrollbar grid max-h-[35dvh] shrink-0 gap-3 overflow-y-auto px-4 pt-4 pb-0.5 max-sm:auto-cols-[10rem] max-sm:grid-flow-col max-sm:overflow-x-auto sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]'

/** The board scrolls sideways between columns when the window is too narrow for all three. */
export const BOARD_CLASS =
  'thin-scrollbar grid min-h-0 min-w-0 flex-1 gap-4 p-4 max-lg:snap-x max-lg:snap-mandatory max-lg:scroll-px-4 max-lg:auto-cols-[86%] max-lg:grid-flow-col max-lg:grid-rows-1 max-lg:overflow-x-auto sm:max-lg:auto-cols-[46%] lg:grid-cols-3'

export const COLUMN_CLASS = 'flex min-h-0 min-w-0 snap-start flex-col rounded-xl bg-muted/40'
export const COLUMN_HEADER_CLASS = 'flex items-center justify-between px-3 py-2'
export const COLUMN_LIST_CLASS =
  'thin-scrollbar flex min-h-0 flex-col gap-2 overflow-y-auto p-1 px-2 pb-2'
