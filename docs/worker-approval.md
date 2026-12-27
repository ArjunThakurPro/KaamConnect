# Worker Verification Procedure

Use a controlled test worker account and do not modify real customer or worker records.

1. Register a worker normally and complete the worker profile.
2. Add at least one worker service and at least one worker service area.
3. Submit verification through `/pages/worker/verification.html`.
4. Sign in as an authorized admin and open `/pages/admin/verification.html`.
5. Select the **Pending** or **Submitted** tab.
6. To approve, confirm the action. The database RPC verifies that the profile has a name, service, and working area.
7. To reject, enter a rejection reason and confirm.

Approved test workers become eligible for public discovery only if RLS permits the required profile/service/area reads and the worker has matching availability and location data.
