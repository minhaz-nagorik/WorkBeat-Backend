> **Read first — this task list is not the requirement.**
> Capabilities: `slack-alerts`
> The requirements are in [`specs/`](specs/). Run `cd docs && openspec show name-alerts-by-reason`.

## 1. API

- [x] 1.1 `mail.ts`: the console's `configReason` labels; `alertLabel` takes the event's detail
- [x] 1.2 The instant alert and digest queries read `t.detail`
- [x] 1.3 `mail.test.ts`: reason, unknown reason, no reason, other types
