# Testing & Verification Governance Rules

- **Test-Before-Handoff (TBH)**: No task, action, or feature step can be considered "done," "complete," or "ready for review" without corresponding unit or integration tests written and running 100% green.
- **Continuous Validation**: After implementing any functional changes or code edits, you must immediately write the associated tests and run the test suite to confirm zero regressions. You are forbidden from proceeding to a new feature until the active feature's tests run green.
- **Coverage Gates**: All new business logic, mathematical engines (such as ELO), and database interfaces must maintain a strict **80% branch and statement coverage** threshold.
- **Isolated State Verification**: All database-related tests must execute against a temporary, isolated SQLite `test.db` which is fully wiped and re-migrated before every run. No tests are allowed to run against development or production databases.
- **Pre-Handoff Validation Report**: Before concluding any turn or asking for feedback on completed code, you must output a "Verification Report" showing the test execution results and code coverage metrics.
