# Error-Log Domain Overview

## Role

Collects events raised anywhere in the system (`reportist-analyzer` and `reportist-ai-gateway`) — normal events, warnings, errors, and critical faults — **persists them in the Supabase `error_logs` table**, and sends important alerts to a Discord webhook.

## Event levels and handling

| Level | Description | Stored in DB table (`error_logs`) | Discord alert |
|:---|:---|:---:|:---:|
| `INFO` | Normal event (batch start/finish, successful screening, etc.) | Yes (all) | Optional (summary) |
| `WARNING` | Warning event (partial failure, retry, threshold reached) | Yes (all) | Yes |
| `ERROR` | Error (trade failure, analysis failure, API call error) | Yes (all) | Yes (immediately) |
| `CRITICAL` | Critical error (keys exhausted, auth failure, process halted) | Yes (all) | Yes (immediately) |

## Related documents

- [Data structures](./data-structures.md)
- [Function specifications](./functions.md)
