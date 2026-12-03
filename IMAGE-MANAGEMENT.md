# BoardPoint Image Management

## Supabase setup

Create these Storage buckets:

- `profile-photos`: private
- `property-photos`: public
- `room-photos`: public

Upload limit: 5 MB per image. Supported formats: JPEG, PNG, and WebP.

Add these backend environment variables:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
DATABASE_URL=your-postgresql-url
```

Never place `SUPABASE_SERVICE_ROLE_KEY` in Expo variables or the mobile application.

Run [backend/sql/20261203_image_management.sql](backend/sql/20261203_image_management.sql) in the Supabase SQL editor. Review it before execution.

## Storage policies

The migration adds table RLS policies. Configure Storage RLS separately so authenticated providers can insert, update, and delete only objects inside their own user/property/room folders. Listing buckets must allow public reads. The profile bucket should not allow anonymous reads.

The FastAPI backend uses the service-role key only on the server and verifies application ownership before Storage operations.

## API endpoints

- `GET /api/images/profile`
- `POST /api/images/profile`
- `DELETE /api/images/profile`
- `GET /api/images/properties/{property_id}`
- `POST /api/images/properties/{property_id}`
- `PATCH /api/images/properties/{property_id}/images/{image_id}/primary`
- `PATCH /api/images/properties/{property_id}/images/reorder`
- `DELETE /api/images/properties/{property_id}/images/{image_id}`
- `GET /api/images/rooms/{room_id}`
- `POST /api/images/rooms/{room_id}`
- `PATCH /api/images/rooms/{room_id}/images/{image_id}/primary`
- `PATCH /api/images/rooms/{room_id}/images/reorder`
- `DELETE /api/images/rooms/{room_id}/images/{image_id}`

Multipart upload fields use `file` for a single image or repeated `file` fields for multiple images.

## Frontend

The account screen supports selecting, replacing, previewing, and deleting a profile photo. The provider listing wizard uploads the selected room cover image after the room is created or updated. Renter matchmaking results use the primary room image URL when available.
