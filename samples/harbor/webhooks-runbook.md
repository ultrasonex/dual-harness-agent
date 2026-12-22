# Runbook: webhook delivery problems

Use this when a merchant says that Harbor is not sending events, or that events arrive twice.

## How delivery works

Harbor sends each event as a `POST` to the merchant's endpoint and waits up to 10 seconds for a 2xx response. If delivery fails, Harbor retries after 1 minute, 5 minutes, 30 minutes, 2 hours and then every 6 hours, for up to 72 hours in total. After that the event is marked `abandoned`.

Events can arrive more than once and out of order. This is expected. Merchants must use the `event_id` field to ignore duplicates.

## Diagnose

1. Open Developers, then Webhooks, and check the endpoint's status.
2. `timeout` means the merchant's server took longer than 10 seconds. Advise them to return 200 first and process the event afterwards.
3. `signature_mismatch` in the merchant's own logs usually means they verify a parsed body instead of the raw bytes, or they rotated the signing secret.
4. `disabled` means that the endpoint failed for 72 hours without a success. The merchant must turn it back on.

## Replay missed events

The merchant can call `POST /v2/events/replay` with a start and end time. The range cannot exceed 7 days, and events older than 30 days are no longer available. Replayed events keep their original `event_id`.

## Escalate

Page the Events on-call engineer if more than 20 merchants report missing events in one hour, or if the delivery success rate on the status page is below 98%.
