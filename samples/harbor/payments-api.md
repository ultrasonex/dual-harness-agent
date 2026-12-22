# Harbor Payments API: errors support sees most

Base URL: `https://api.harbor.example/v2`. All amounts are integers in the smallest currency unit, so 10.00 EUR is `1000`.

## Idempotency

Send an `Idempotency-Key` header with every `POST`. Harbor stores the result for 24 hours. Repeating the request with the same key returns the first result and does not charge twice. Reusing a key with a different body returns `422 idempotency_mismatch`.

## Error codes

| Code | HTTP status | Meaning | What to tell the merchant |
|---|---|---|---|
| `card_declined` | 402 | The issuing bank refused | Ask the cardholder to contact their bank |
| `already_settled` | 409 | Too late to reverse | Issue a refund instead |
| `refund_window_closed` | 409 | Past the refund window | See the refund policy, section 3 |
| `dispute_open` | 409 | A chargeback is open | Respond to the dispute, do not refund |
| `idempotency_mismatch` | 422 | Key reused with a new body | Use a new key for a new request |
| `rate_limited` | 429 | More than 100 requests a second | Back off using the `Retry-After` header |

## Rate limits

The default limit is 100 requests a second for each merchant account, and 5 a second for `/refunds`. The Scale plan allows 500 and 25. Limits are per account, not per API key, so creating more keys does not help.

## Strong customer authentication

EU and UK card payments may return the status `requires_action`. The merchant must send the cardholder to the `redirect_url`. If the cardholder does not finish within 15 minutes, the payment expires and no money moves.
