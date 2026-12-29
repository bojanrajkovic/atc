# 0009: Hiding completed work is separate from deleting it

**Status:** Accepted (2026-05-22)

## Context

Snapshots included every completed run, so they kept growing and the dashboard filled with old work. Deleting old rows would fix that. It would also force anyone who wants a short dashboard to lose their history.

## Decision

`ATC_DISPLAY_TTL` hides completed runs and jobs after a set time, one hour by default. The rows stay in the database.

**Both the server and the client filter.** The server's filter keeps snapshots small. The client's filter removes work from an open dashboard as it ages, without a new snapshot. The snapshot includes the setting, so both use the same value.

**The event stream isn't filtered by age.** The client already hides old work, and filtering on the server would mean tracking a cutoff for each client.

**The setting needs a restart.** That matches the other time settings. Live reload would need a second way to send the value to clients.

**The minimum is 60 seconds.** Anything shorter would hide work while people are still reading it.

**A completed run with no completion time stays visible.** Older rows may not have one.

**The two sides use their own clocks.** They can disagree by the difference between those clocks, which is small compared with the setting.

## Consequences

- Snapshots contain active work plus the last hour of completed work.
- Runs and jobs still accumulate in Postgres, because nothing deletes them.
- In-memory mode deletes completed work after an hour, so a longer setting has no effect there.
- GitHub sends no completion time for runs. ATC uses `updated_at` from the `completed` event.
