//! Job, step, and runner types.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::types::{JobId, RunId};

/// Status of a job in its lifecycle.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "PascalCase")]
#[ts(export)]
pub enum JobStatus {
    /// Job is waiting in the queue.
    Queued,
    /// Job is waiting for a deployment approval or another protection rule.
    Waiting,
    /// Job is currently executing on a runner.
    InProgress,
    /// Job has finished executing.
    Completed,
}

/// Conclusion of a completed job.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "PascalCase")]
#[ts(export)]
pub enum JobConclusion {
    /// Job succeeded.
    Success,
    /// Job failed.
    Failure,
    /// Job was cancelled.
    Cancelled,
    /// Job exceeded time limit.
    TimedOut,
    /// Job requires manual intervention.
    ActionRequired,
    /// Job became stale.
    Stale,
    /// Job completed with neutral result.
    Neutral,
    /// Job was skipped.
    Skipped,
}

/// Status of a step within a job.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "PascalCase")]
#[ts(export)]
pub enum StepStatus {
    /// Step is waiting to execute.
    Queued,
    /// Step is currently executing.
    InProgress,
    /// Step has finished executing.
    Completed,
}

/// A step within a job.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Step {
    /// Position number within the job (1-based).
    pub number: i64,
    /// Display name of the step.
    pub name: String,
    /// Current lifecycle status.
    pub status: StepStatus,
    /// Final conclusion, populated when status is `Completed`.
    pub conclusion: Option<JobConclusion>,
    /// When the step started executing.
    pub started_at: Option<DateTime<Utc>>,
    /// When the step finished executing.
    pub completed_at: Option<DateTime<Utc>>,
}

/// Information about the runner executing a job.
///
/// This is a composed struct (not flattened into `Job`) to enable
/// runner pool derivation and group-level reporting.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct RunnerInfo {
    /// Unique identifier for the runner.
    pub id: i64,
    /// Display name of the runner.
    pub name: String,
    /// Runner group name, if grouped.
    pub group_name: Option<String>,
}

/// A job within a workflow run.
///
/// Created and updated by `JobEvent`s. Steps use snapshot
/// semantics — the entire `Vec<Step>` is replaced on each event.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Job {
    /// Unique identifier for this job.
    pub id: JobId,
    /// Display name of the job.
    pub name: String,
    /// Back-reference to the parent workflow run.
    pub run_id: RunId,
    /// Current lifecycle status.
    pub status: JobStatus,
    /// Final conclusion, populated when status is `Completed`.
    pub conclusion: Option<JobConclusion>,
    /// Runner assigned to this job, populated when a runner picks it up.
    pub runner: Option<RunnerInfo>,
    /// Runner labels this job requires.
    pub labels: Vec<String>,
    /// Steps within this job, ordered by step number.
    pub steps: Vec<Step>,
    /// When the job was created.
    pub created_at: DateTime<Utc>,
    /// When the job started executing.
    pub started_at: Option<DateTime<Utc>>,
    /// When the job finished executing.
    pub completed_at: Option<DateTime<Utc>>,
    /// Attempt number of the parent run this job belongs to (1-based). A re-run
    /// reuses the parent `run_id` with a higher attempt and fresh job IDs;
    /// stores filter jobs to the run's current attempt so prior-attempt jobs
    /// drop out of the snapshot and live views.
    pub run_attempt: i32,
}

use std::fmt;

/// Error returned when an invalid job status transition is attempted.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InvalidJobTransition {
    /// The current status.
    pub from: JobStatus,
    /// The attempted target status.
    pub to: JobStatus,
}

impl fmt::Display for InvalidJobTransition {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "invalid job transition: {:?} -> {:?}",
            self.from, self.to
        )
    }
}

impl std::error::Error for InvalidJobTransition {}

impl JobStatus {
    /// Attempt to transition to the target status.
    ///
    /// Returns the new status on success, or `InvalidJobTransition` if
    /// the transition is not allowed. Same-status transitions are
    /// idempotent and always succeed.
    ///
    /// # Valid transitions
    ///
    /// - `Queued` -> `Waiting` | `InProgress` | `Completed`
    /// - `Waiting` -> `Queued` | `InProgress` | `Completed`
    /// - `InProgress` -> `Completed`
    ///
    /// `Queued` -> `Completed` handles GitHub's cancellation behavior: when a
    /// run is cancelled before a Queued job starts, GitHub emits a
    /// `workflow_job completed` event directly from `Queued` — no `InProgress`
    /// event is sent. Rejecting this transition causes those events to be
    /// silently dropped, leaving orphaned Queued jobs in the store.
    ///
    /// A job that needs approval goes `Queued` -> `Waiting` -> `Queued` ->
    /// `InProgress`, because GitHub queues it again after the approval. A
    /// job that ends without approval goes from `Waiting` to `Completed`.
    ///
    /// # Errors
    ///
    /// Returns `InvalidJobTransition` for any transition not listed above
    /// (excluding idempotent same-status).
    pub fn transition_to(self, target: Self) -> Result<Self, InvalidJobTransition> {
        if self == target {
            return Ok(self);
        }
        match (self, target) {
            (Self::Queued, Self::Waiting | Self::InProgress | Self::Completed)
            | (Self::Waiting, Self::Queued | Self::InProgress | Self::Completed)
            | (Self::InProgress, Self::Completed) => Ok(target),
            _ => Err(InvalidJobTransition {
                from: self,
                to: target,
            }),
        }
    }

    /// Returns the set of statuses that can validly transition to `target`,
    /// inclusive of `target` itself (so same-status replay is admitted).
    /// Consistent with `transition_to` — verified by property test.
    #[must_use]
    pub fn predecessors_of(target: Self) -> &'static [Self] {
        match target {
            Self::Queued | Self::Waiting => &[Self::Queued, Self::Waiting],
            Self::InProgress => &[Self::Queued, Self::Waiting, Self::InProgress],
            Self::Completed => &[
                Self::Queued,
                Self::Waiting,
                Self::InProgress,
                Self::Completed,
            ],
        }
    }
}

#[cfg(test)]
pub(crate) mod arb {
    use super::JobStatus;
    use proptest::prelude::*;

    impl Arbitrary for JobStatus {
        type Parameters = ();
        type Strategy = proptest::strategy::BoxedStrategy<Self>;

        fn arbitrary_with(_args: Self::Parameters) -> Self::Strategy {
            prop_oneof![
                Just(JobStatus::Queued),
                Just(JobStatus::Waiting),
                Just(JobStatus::InProgress),
                Just(JobStatus::Completed),
            ]
            .boxed()
        }
    }
}

#[cfg(test)]
mod tests;
