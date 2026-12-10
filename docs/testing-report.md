# IncidentHub — Test and progress log
All cases pending; no results claimed.

| Test | Expected | Actual/status |
|---|---|---|
| Register and duplicate email | Success then conflict | Pending |
| Register with admin role | Rejected or forced Reporter | Pending |
| Login wrong password | 401 | Pending |
| Missing/expired JWT | 401 or valid refresh | Pending |
| Refresh reuse / logout | Revoked refresh rejected | Pending |
| Reporter accesses admin API | 403 | Pending |
| Reporter accesses another incident | Denied | Pending |
| Deactivated account | Access denied | Pending |
| Email OTP delivery | Real email received | Pending |
| Wrong/expired/reused OTP | Rejected | Pending |
| Reset password | New password works; old sessions invalidated | Pending |
| Guest submits incident | Persisted and tracking delivered | Pending |
| Guest guesses reference | No private data disclosed | Pending |
| Invalid incident fields | Validation error | Pending |
| Assign inactive/non-engineer | Rejected | Pending |
| Engineer updates unassigned incident | Denied | Pending |
| Invalid status transition | Rejected | Pending |
| Resolve/reopen | Correct timestamps and status | Pending |
| Search/filter/pagination | Correct scoped records | Pending |
| Dashboard | Counts match authorized database records | Pending |
| Comments/audit | Correct actor and permissions | Pending |
| Network/database failure | Safe error response and UI state | Pending |
| Responsive UI | Major workflows usable on mobile/desktop | Pending |

Record date, command, expected/actual result, evidence, bug fix commit and retest. List known limitations honestly in README.
