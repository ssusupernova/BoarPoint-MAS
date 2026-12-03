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

Supabase sessions persist in secure device storage on native platforms and browser storage on web. On app startup the frontend validates the saved session against the active BoardPoint profile before exposing authenticated routes; provider state resets when the authenticated identity changes. Password reset requests use the configured `boardpoint://auth/reset-password` deep link, and recovery sessions must be verified before a new password can be saved. Add the redirect URL to the Supabase Auth URL allowlist. To connect protected FastAPI operations, pass the Supabase access token to the server and verify it there before looking up the account role or record ownership.

The exported service objects are the frontend integration points. Their names and TypeScript types describe the screen needs. Map confirmed API responses to those types inside each adapter.

| Module | Integration point | Next work |
| --- | --- | --- |
| 01 · Account access | `authService` in `src/features/access/session.tsx` | Verified session restoration, sign-out, and password recovery are connected. Configure Supabase and apply the profile migration. |
| 02 · Renter | `renterService` in `src/features/renter/state.tsx` | Preference saving, ranked matchmaking, negotiation start/respond/history, booking confirmation, and renter booking history are connected. |
| 03 · Outcomes | `Outcome` and `RenterStage` | Return an empty match list for a confirmed no-match result, and map explicit business outcomes to the other three screens. Preserve network errors as errors. |
| 04 · Provider | `providerService` in `src/features/provider/state.tsx` | Property/room listing, provider booking history, and provider-owned negotiation history are connected. Cover images and house rules are not stored by the current schema/API. |
| 05 · Admin | `adminService` in `src/features/admin/workspace.tsx` | Dashboard statistics now use the existing `/api/admin/dashboard` endpoint. Continue verifying approval actions, audit records, and any supported notification/announcement functionality. |

Renter preference submission uses `POST /api/agents/renter/preferences`. The endpoint accepts the fields used by `RenterAgent.save_renter_preferences`, takes the renter ID from the authenticated active user, and rejects non-renter accounts. The frontend saves preferences before requesting `GET /api/agents/matchmaking/{renter_id}`. Matchmaking reads the saved record and returns ranked `eligible_rooms` with `suitability_score`; the frontend maps these values to the renter's room cards. `GET /api/agents/renter/{renter_id}/preferences` remains available for reading saved preferences.

Negotiation start and response use the existing `POST /api/agents/negotiation/start` and `POST /api/agents/negotiation/{negotiation_id}/respond` handlers, which accept scalar query parameters. The renter UI takes the renter ID from the signed-in session and maps the returned status, round, issues, agreed terms, and provider counteroffer without running its own negotiation logic. Both handlers require an authenticated active renter: start verifies the supplied renter ID against that profile, and respond verifies that the negotiation belongs to it.

`GET /api/agents/negotiations` restores saved negotiation records and persisted offer rows for the authenticated renter. The UI loads this history after refresh and maps the returned room and agreed terms. Provider counteroffer values are not currently stored in `negotiation_offers`, so an outstanding counteroffer cannot be reconstructed after refresh.

Booking confirmation uses `POST /api/agents/booking/{negotiation_id}/confirm`. It requires an authenticated renter who owns the negotiation and returns the confirmed booking, which the renter UI maps to the confirmed booking screen. `GET /api/agents/bookings` returns bookings joined with room and property details for the authenticated renter only; the bookings screen reloads these records when opened.

Provider listing management uses authenticated endpoints under `/api/agents/provider/properties`: `GET` lists only the signed-in provider's properties with rooms, `POST` creates a pending property, and `PATCH /{property_id}` updates an owned property without changing its verification status. `GET` and `POST /{property_id}/rooms` list/create rooms only after verifying property ownership; `PATCH /api/agents/provider/rooms/{room_id}` verifies ownership through the room's property. The existing `/api/agents/provider/{provider_id}/information` route now also requires an authenticated provider and rejects IDs that do not match that account. Room responses include existing availability and private negotiation-preference records so the current editor can reload those supported values. Provider IDs and property verification status are never accepted from the client. A provider-created property remains pending until approved through the existing admin workflow.

The provider editor maps its property description, room description, room terms, inclusions, availability, and supported rent/deposit/lease negotiation settings to the existing database models. Cover-image selection remains preview-only, and house-rule controls are not persisted because neither is represented by the current backend schema/API.

`GET /api/agents/provider/bookings` returns bookings only when their room belongs to a property owned by the authenticated provider. It joins the existing booking, room, property, and renter records and returns rental terms, status, dates, property location, inclusions, and renter contact details. The provider Bookings screen loads this endpoint on opening and is read-only; it does not add booking decision actions.

`GET /api/agents/provider/negotiations` returns negotiations scoped to the authenticated provider's owned properties, with room/property details, renter contact information, actual persisted offer rows, status, and agreed terms when present. The Provider Negotiation History screen is read-only. Provider counteroffer terms are not stored by the current negotiation implementation and are therefore not reconstructed or displayed.

The previous demo remains available from the earlier Admin preview commit in Git history.
