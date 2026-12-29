import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createMockRunEvent } from '@/lib/test-utils/factories'
import { applyRunEvent } from '@/lib/test-utils/store'
import { runStore } from './runs'

describe('RunStore', () => {
  beforeEach(() => {
    runStore.getState().clear()
  })

  afterEach(() => {
    runStore.getState().clear()
  })

  describe('Create new run for unknown run ID', () => {
    it('should create a new run when given an envelope for an unknown run ID', () => {
      const runId = 1n
      applyRunEvent(createMockRunEvent({ runId }))

      expect(runStore.getState().runs.has(runId)).toBe(true)
      const run = runStore.getState().runs.get(runId)!
      expect(run.id).toBe(runId)
      expect(run.org).toBe('test-org')
      expect(run.repo).toBe('test-repo')
      expect(run.status).toBe('Queued')
    })

    it('should handle Requested action creating a Queued run', () => {
      applyRunEvent(createMockRunEvent({ runId: 2n }))

      const run = runStore.getState().runs.get(2n)!
      expect(run.status).toBe('Queued')
      expect(run.conclusion).toBeNull()
    })
  })

  describe('Update existing run status and fields', () => {
    it('should update an existing run from Queued to InProgress', () => {
      const runId = 3n

      // Create initial Queued run (workflowName 'CI' comes from the factory default)
      applyRunEvent(createMockRunEvent({ runId }))
      expect(runStore.getState().runs.get(runId)!.status).toBe('Queued')

      // Update to InProgress — GitHub often sends null workflow metadata in
      // subsequent events, so the prior 'CI' must be preserved.
      applyRunEvent(
        createMockRunEvent({
          runId,
          workflowName: null,
          workflowPath: null,
          runStartedAt: '2025-01-01T00:00:10Z',
          updatedAt: '2025-01-01T00:00:10Z',
          action: { type: 'InProgress' },
        }),
      )

      const updated = runStore.getState().runs.get(runId)!
      expect(updated.status).toBe('InProgress')
      expect(updated.workflowName).toBe('CI') // Should be preserved from first event
      expect(updated.runStartedAt).toBe('2025-01-01T00:00:10Z')
    })

    it('should update from InProgress to Completed with conclusion', () => {
      const runId = 4n

      // Create Queued (workflowName 'CI' from factory default)
      applyRunEvent(createMockRunEvent({ runId }))

      // Update to InProgress
      applyRunEvent(
        createMockRunEvent({
          runId,
          workflowName: null,
          workflowPath: null,
          runStartedAt: '2025-01-01T00:00:10Z',
          updatedAt: '2025-01-01T00:00:10Z',
          action: { type: 'InProgress' },
        }),
      )

      // Update to Completed
      applyRunEvent(
        createMockRunEvent({
          runId,
          workflowName: null,
          workflowPath: null,
          runStartedAt: '2025-01-01T00:00:10Z',
          updatedAt: '2025-01-01T00:00:20Z',
          action: { type: 'Completed', data: { conclusion: 'Success' } },
        }),
      )

      const completed = runStore.getState().runs.get(runId)!
      expect(completed.status).toBe('Completed')
      expect(completed.conclusion).toBe('Success')
      expect(completed.workflowName).toBe('CI') // Preserved from first event
    })

    it('should preserve existing fields when new envelope has null values', () => {
      const runId = 5n

      // Initial event with all fields
      applyRunEvent(
        createMockRunEvent({
          runId,
          workflowName: 'MyWorkflow',
          workflowPath: '.github/workflows/my.yml',
          branch: 'develop',
          commitMessage: 'Initial commit',
          runStartedAt: '2025-01-01T00:00:05Z',
        }),
      )

      // Second event with nulls (typical for GitHub events)
      applyRunEvent(
        createMockRunEvent({
          runId,
          workflowName: null,
          workflowPath: null,
          branch: null,
          commitMessage: null,
          updatedAt: '2025-01-01T00:00:10Z',
          action: { type: 'InProgress' },
        }),
      )

      const run = runStore.getState().runs.get(runId)!
      expect(run.workflowName).toBe('MyWorkflow') // Preserved (optional field)
      expect(run.workflowPath).toBe('.github/workflows/my.yml') // Preserved (optional field)
      expect(run.branch).toBeNull() // Overwritten (backend always replaces)
      expect(run.commitMessage).toBeNull() // Overwritten (backend always replaces)
    })
  })

  describe('Idempotent duplicate events', () => {
    it('should handle duplicate run events without creating duplicates', () => {
      const runId = 70n
      const envelope = createMockRunEvent({ runId })

      // Apply same event twice
      applyRunEvent(envelope)
      expect(runStore.getState().runs.size).toBe(1)
      const firstRun = runStore.getState().runs.get(runId)!

      applyRunEvent(envelope)
      expect(runStore.getState().runs.size).toBe(1) // Still 1, not 2
      const secondRun = runStore.getState().runs.get(runId)!

      // Same run object (idempotent)
      expect(firstRun.status).toBe('Queued')
      expect(secondRun.status).toBe('Queued')
    })

    it('should handle the same status update multiple times without error', () => {
      const runId = 72n

      // Scenario: Completed event fires multiple times with same data
      const completionEnvelope = createMockRunEvent({
        runId,
        runStartedAt: '2025-01-01T00:00:05Z',
        updatedAt: '2025-01-01T00:00:15Z',
        action: { type: 'Completed', data: { conclusion: 'Success' } },
      })

      // Apply multiple times
      applyRunEvent(completionEnvelope)
      expect(runStore.getState().runs.get(runId)!.conclusion).toBe('Success')

      applyRunEvent(completionEnvelope)
      expect(runStore.getState().runs.get(runId)!.conclusion).toBe('Success')
      expect(runStore.getState().runs.size).toBe(1) // Still just one run
    })
  })

  describe('Re-run with higher run_attempt', () => {
    it('reopens a completed run and clears its terminal conclusion', () => {
      const runId = 50n
      // Attempt 1 completes as Cancelled.
      applyRunEvent(createMockRunEvent({ runId, runAttempt: 1, action: { type: 'Requested' } }))
      applyRunEvent(
        createMockRunEvent({
          runId,
          runAttempt: 1,
          action: { type: 'Completed', data: { conclusion: 'Cancelled' } },
        }),
      )
      expect(runStore.getState().runs.get(runId)!.status).toBe('Completed')
      expect(runStore.getState().runs.get(runId)!.conclusion).toBe('Cancelled')

      // Attempt 2 (re-run) arrives in_progress. Mirrors the backend reset:
      // the run reopens and the stale Cancelled conclusion is dropped.
      applyRunEvent(createMockRunEvent({ runId, runAttempt: 2, action: { type: 'InProgress' } }))

      const run = runStore.getState().runs.get(runId)!
      expect(run.status).toBe('InProgress')
      expect(run.runAttempt).toBe(2)
      expect(run.conclusion).toBeNull()
      expect(runStore.getState().runs.size).toBe(1)
    })

    it('ignores a stale lower-attempt run event (no regression)', () => {
      const runId = 51n
      // Client already holds attempt 2, in progress.
      applyRunEvent(createMockRunEvent({ runId, runAttempt: 2, action: { type: 'InProgress' } }))

      // A delayed attempt-1 Completed frame arrives (e.g. older replica during
      // a rolling deploy). It must not overwrite or regress the live attempt.
      applyRunEvent(
        createMockRunEvent({
          runId,
          runAttempt: 1,
          action: { type: 'Completed', data: { conclusion: 'Cancelled' } },
        }),
      )

      const run = runStore.getState().runs.get(runId)!
      expect(run.status).toBe('InProgress')
      expect(run.runAttempt).toBe(2)
      expect(run.conclusion).toBeNull()
    })

    it('preserves sticky workflow metadata when a re-run reopens via an in_progress frame', () => {
      const runId = 52n
      // Attempt 1 established workflowName/workflowPath.
      applyRunEvent(
        createMockRunEvent({
          runId,
          runAttempt: 1,
          workflowName: 'CI',
          workflowPath: '.github/workflows/ci.yml',
          action: { type: 'Completed', data: { conclusion: 'Failure' } },
        }),
      )

      // Re-run's first frame is in_progress (attempt 2) with workflow metadata
      // omitted — GitHub sends null `workflow` on in_progress. The reset must
      // clear the terminal conclusion but keep the sticky metadata.
      applyRunEvent(
        createMockRunEvent({
          runId,
          runAttempt: 2,
          workflowName: null,
          workflowPath: null,
          action: { type: 'InProgress' },
        }),
      )

      const run = runStore.getState().runs.get(runId)!
      expect(run.status).toBe('InProgress')
      expect(run.runAttempt).toBe(2)
      expect(run.conclusion).toBeNull()
      expect(run.workflowName).toBe('CI')
      expect(run.workflowPath).toBe('.github/workflows/ci.yml')
    })
  })
})
