## Why

Both agents send most removal and protection findings as one event type, `config_changed`, and say which one in `detail.reason`: an uninstall with or without the token, a stopped, deleted or disabled WorkBeat service, deleted data, Mac protection turned off. The admin console names each alert by that reason (admin A22, A23), but alert emails and Slack messages name every one "WorkBeat settings edited", so a disabled or uninstalled WorkBeat reaches an inbox as a settings edit.

## What Changes

- An alert email or Slack line names a `config_changed` event by its `detail.reason`, in the admin console's words; a missing or unknown reason keeps "WorkBeat settings edited".
- Instant alerts and digests read `detail` for this; nothing else in the message changes.

## Capabilities

### Modified Capabilities
- `slack-alerts`: alert messages name a settings event by its reason.

## Impact

- `apps/api/src/mail.ts` (labels, instant alert query), `apps/api/src/alert-digest.ts` (digest query).
- No schema, route or agent contract change. Labels follow WorkBeat-Admin `src/lib/labels.ts` (`configReason`).
