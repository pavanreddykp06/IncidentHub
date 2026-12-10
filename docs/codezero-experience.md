# Code0 / CodeZero — Development plan and evidence log

Status: all five activities planned; none performed or verified yet.

Required extension: https://marketplace.visualstudio.com/items?itemName=frigga.code0
Install in VS Code using Extensions search `frigga.code0` or `code --install-extension frigga.code0`. Open extension and follow its actual onboarding. Confirm account, repository and supported coding agent requirements from installed version before proceeding. Do not assume access or share secrets.

## Planned activities

| ID  | When                          | Prompt to adapt to actual repository                                                                                                         | Independent verification                                                                            |
| --- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| C01 | Before backend implementation | Review project-plan.md; propose MongoDB schemas, relationships, indexes and validation. Explain tradeoffs before editing.                    | Inspect schema, test required fields, uniqueness and relationships.                                 |
| C02 | Authentication phase          | Implement JWT access/refresh authentication, bcrypt, secure cookies, RBAC and ownership checks. Explain middleware and security decisions.   | Valid/invalid login, missing/expired token, refresh reuse, privilege escalation, cross-user access. |
| C03 | Recovery phase                | Implement email OTP recovery with secure generation/storage, expiry, attempt limits, resend cooldown and single-use reset authorization.     | Real delivery, wrong/expired/reused OTP, reset and session revocation.                              |
| C04 | Incident phase                | Implement incident APIs, guest submission and private tracking, assignment and validated lifecycle. Review authorization for every endpoint. | CRUD, assignment, invalid transitions, guest tracking and privacy.                                  |
| C05 | Final QA                      | Review code for security, validation, error handling and missing tests. Propose targeted fixes and integration tests.                        | Reproduce defects, inspect diff, run tests and record actual results.                               |

## Evidence template — copy for each activity

- Activity ID / date:
- Actual prompt:
- Code0 response and files changed:
- Suggestions accepted/rejected and why:
- Independent modifications:
- Verification commands and actual results:
- Remaining limitations:
- Screenshot path (redacted):
- Git commit hash:
- Status: Planned / In progress / Verified / Blocked

Save evidence under docs/screenshots/codezero/. Do not claim AI usage or successful tests until performed. Never publish credentials, OTPs, access tokens, private incident details or personal data. Summarize 3–5 completed activities in README.


## Environment Setup Verification

- Date: 10 December 2026
- AI Tool: CodeZero VS Code Extension
- AI Provider: OpenAI Codex
- Task: Read and summarize the project README.
- Initial issue: Windows unelevated sandbox error.
- Resolution: Configured the elevated Windows sandbox.
- Outcome: CodeZero successfully read README.md and
  summarized the planned application features.
- File modifications: None reported by CodeZero.
- Evidence: screenshots/codezero/00-setup-verification.png

This activity is an environment verification task and
is not counted among the five official AI-assisted
development activities.