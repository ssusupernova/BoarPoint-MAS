# Frontend integration handoff

The app starts signed out. Login, registration, and password reset validate input and call the auth service. Until an adapter is connected, the screen reports that the operation is unavailable. Protected screens require a verified signed-in role. Development and release builds use the same data path.

The exported service objects are the frontend integration points. Their names and TypeScript types describe the screen needs. Map confirmed API responses to those types inside each adapter.

| Module | Integration point | Next work |
| --- | --- | --- |
| 01 · Account access | `authService` in `src/features/access/session.tsx` | Connect Supabase sign-in, registration, reset, and sign-out. Add verified session restoration and reset-link handling. Look up the verified account role. Admin access must be provisioned and authorized server-side. |
| 02 · Renter | `renterService` in `src/features/renter/state.tsx` | Save preferences before matching. Map backend IDs, terms, status, and offers. Connect the read methods to the signed-in user's negotiation and booking lists. The response method is available for a counteroffer flow. Display booking confirmation only after a booking record is returned. |
| 03 · Outcomes | `Outcome` and `RenterStage` | Return an empty match list for a confirmed no-match result, and map explicit business outcomes to the other three screens. Preserve network errors as errors. |
| 04 · Provider | `providerService` in `src/features/provider/state.tsx` | List owned rooms, negotiations, and bookings. Upload the local cover URI before saving. Return the saved listing with its backend ID and remote image URL. Keep private limits restricted to the owner and authorized backend processing. |
| 05 · Admin | `adminService` in `src/features/admin/workspace.tsx` | Map dashboard records, approval status, notifications, and audit entries. Verify permissions on each request and return server state after decisions and announcements. Use authenticated actor and server timestamps for audits. |

The checked-in FastAPI routes under `/api/agents` cover renter preferences, provider information, matching, negotiation start and response, and booking confirmation. Its current start and response handlers declare scalar query parameters. Confirm auth, request and response fields, ID ownership, and status mapping with the backend owner. The adapter placeholders deliberately return an error until connected. The forms, record lists, empty states, and retry controls remain available for those adapters.

The previous demo remains available from the earlier Admin preview commit in Git history.
