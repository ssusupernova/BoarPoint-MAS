# Frontend integration handoff

The app starts signed out. Supabase handles sign-in and public registration. The app looks up the current user's BoardPoint profile and routes active renters, providers, and admins to their own screens. Development and release builds use the same data path.

## Configure authentication for a team test

1. Have the backend owner review and apply `backend/sql/auth_profiles.sql` after `schema.sql` in the team's Supabase project or staging project. The migration adds a self-profile lookup and provisions renter/provider profiles on signup. It also enables row-level security and removes client write privileges on `public.users`.
2. Create `.env.local` in the app root with your team's project URL and **publishable** key, then restart Expo.

   ```dotenv
   EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
   ```

   Use the publishable key only. The database password and service-role or secret keys belong on the server.
3. Create admin identities through Supabase Auth administration. A trusted operator links the Auth user's UUID to `public.users.auth_user_id` on a profile with `role = 'admin'` and `account_status = 'active'`. Link existing accounts by verified UUID during migration. Email alone does not link an existing profile.
4. Test sign-in separately as an active renter, an approved provider, and an active admin. New provider profiles start pending. Confirm an unapproved provider sees the approval message and a renter cannot open Admin routes. Apply the migration before testing signup. Email confirmation follows the Supabase project's email settings.

This first auth pass keeps the session in memory. Password reset links and session restoration need a separate integration pass. To connect protected FastAPI operations, pass the Supabase access token to the server and verify it there before looking up the account role or record ownership.

The exported service objects are the frontend integration points. Their names and TypeScript types describe the screen needs. Map confirmed API responses to those types inside each adapter.

| Module | Integration point | Next work |
| --- | --- | --- |
| 01 · Account access | `authService` in `src/features/access/session.tsx` | Configure Supabase and apply the profile migration. Add verified session restoration and reset-link handling. |
| 02 · Renter | `renterService` in `src/features/renter/state.tsx` | Save preferences before matching. Map backend IDs, terms, status, and offers. Connect the read methods to the signed-in user's negotiation and booking lists. The response method is available for a counteroffer flow. Display booking confirmation only after a booking record is returned. |
| 03 · Outcomes | `Outcome` and `RenterStage` | Return an empty match list for a confirmed no-match result, and map explicit business outcomes to the other three screens. Preserve network errors as errors. |
| 04 · Provider | `providerService` in `src/features/provider/state.tsx` | List owned rooms, negotiations, and bookings. Upload the local cover URI before saving. Return the saved listing with its backend ID and remote image URL. Keep private limits restricted to the owner and authorized backend processing. |
| 05 · Admin | `adminService` in `src/features/admin/workspace.tsx` | Map dashboard records, approval status, notifications, and audit entries. Verify permissions on each request and return server state after decisions and announcements. Use authenticated actor and server timestamps for audits. |

The checked-in FastAPI routes under `/api/agents` cover renter preferences, provider information, matching, negotiation start and response, and booking confirmation. Its current start and response handlers declare scalar query parameters. Confirm auth, request and response fields, ID ownership, and status mapping with the backend owner. The adapter placeholders deliberately return an error until connected. The forms, record lists, empty states, and retry controls remain available for those adapters.

The previous demo remains available from the earlier Admin preview commit in Git history.
