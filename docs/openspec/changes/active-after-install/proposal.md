## Why

Right after an employee installs WorkBeat, the console shows them Idle for up to about 10 minutes, even though they are at the computer. The first heartbeat comes at enrollment, before the helper has taken a sample, so it has no `input_idle_seconds`. The next heartbeat is 5 minutes later and the first activity sync 10 minutes later. Until then the active rule has nothing to go on. The owner wants new installs shown Active (6 Dec 2026).

## What Changes

- An online device enrolled in the last 15 minutes that has not reported input yet (`last_input_at` NULL) counts as active.
- Once it reports input, the existing rule decides: active within the idle threshold, else idle.

## Impact

- Capability: `employee-directory` (one requirement added). No agent, route or field change.
- Code: `withPresence` in `portal/employees.controller.ts`.
