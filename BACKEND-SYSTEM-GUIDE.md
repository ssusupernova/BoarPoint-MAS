# BoardPoint System and Backend Guide

This document describes the implementation currently in the repository. It is
intended to explain the end-to-end rental workflow, the backend architecture,
and how to generate and train the matchmaking model. It distinguishes
implemented behavior from possible future extensions.

## 1. System overview

BoardPoint is an Expo/React Native client backed by a FastAPI application. The
backend provides renter, provider, matchmaking, negotiation, booking, image,
and administrator APIs. The five agents are Python classes running inside the
same FastAPI process; they are not separately deployed services.

```text
Expo / React Native client
    |-- Supabase Auth: sign-in and access token
    |-- HTTP + Bearer token
    v
FastAPI application
    |-- Auth and role checks
    |-- RenterAgent / ProviderAgent
    |-- MatchmakingAgent + trained Random Forest
    |-- NegotiationAgent + rule-based offer logic
    |-- BookingAgent + booking validation
    |-- Image routes -> Supabase Storage
    v
PostgreSQL (Supabase-hosted in the configured deployment)
    |-- SQLAlchemy ORM models and request-scoped sessions
    |-- SQL schema in backend/sql/schema.sql
```

Supabase Auth and Supabase Storage are external services. The FastAPI agents
and their business logic are application modules, not external agent services.

## 2. End-to-end rental workflow

### 2.1 Authentication and API requests

1. The client signs in with Supabase Auth.
2. For backend requests, it retrieves the Supabase access token and sends it in
   an `Authorization: Bearer <token>` header.
3. FastAPI validates the token using Supabase's JWKS and PyJWT. It checks the
   signature, issuer, and authenticated audience.
4. The backend matches the token subject to `users.auth_user_id` in PostgreSQL
   and checks that the BoardPoint user is active.
5. Route handlers perform role and ownership checks before invoking an agent
   or modifying data.

The backend validates Supabase-issued tokens; it does not issue its own login
JWTs. A matching, active BoardPoint user profile must exist in the database.

### 2.2 Provider listing setup

Providers can create and update properties and rooms, manage room availability,
and configure negotiation limits and negotiability. Listing and image routes
verify that the authenticated provider owns the relevant property or room.
Property records have a verification status; matchmaking only considers
verified properties.

### 2.3 Renter preferences and matchmaking

Renters submit preferred area and optional room type, rent and deposit limits,
lease preferences, move-in date, required inclusions, and priority percentages.
The RenterAgent validates and saves these values. The priority percentages must
total 100%.

When the renter requests matches, the MatchmakingAgent:

1. Loads the renter's saved preferences and candidate rooms.
2. Applies hard eligibility filters. These include active rooms, verified
   properties, matching area, optional room type, rent and deposit bounds,
   lease bounds, required inclusions, availability over the requested rental
   period, and no overlapping confirmed booking.
3. Calculates fit features for each eligible room.
4. Sends those features and the renter's priority weights to the trained
   Random Forest Regressor.
5. Clips predictions to 0–100 and sorts eligible rooms by descending score.

The model ranks eligible rooms; it does not replace the mandatory filters.
Rooms that fail a hard requirement are excluded before the model runs.

### 2.4 Negotiation

The NegotiationAgent implements **rule-based negotiation, not utility-based
negotiation**:

1. A renter starts a negotiation by submitting proposed rent, deposit, and
   lease duration.
2. The agent validates the proposed values and compares them with the
   provider's configured minimum rent, minimum deposit, and lease bounds.
3. If all requirements are met, the negotiation is marked agreed.
4. If requirements are not met and rounds remain, the agent returns a
   counteroffer. For rent and deposit marked negotiable, the code calculates
   `max(provider minimum, midpoint(renter offer, provider minimum))`. Since
   this branch runs only when the renter offer is below the minimum, this
   expression resolves to the provider minimum; it does not produce a gradual
   midpoint concession. For non-negotiable rent, the counter uses the room's
   listed rent; for non-negotiable deposit, it uses the provider minimum.
   Lease duration is moved to the applicable provider boundary whether or not
   its negotiability flag is set.
5. The process ends when requirements are met or the maximum of five rounds is
   reached.

Money is rounded to two decimal places. The provider's stored rent, deposit,
and lease weights are not used to calculate a utility score or determine
acceptance. The implemented offer decisions are based on thresholds and fixed
rules. The renter's submitted offers are recorded in the negotiation history;
provider counteroffer values are returned in the API response rather than
saved as separate provider-offer records.

### 2.5 Booking

Only an agreed negotiation with complete agreed terms can become a booking.
Before creating it, the BookingAgent rechecks that the room is active, the
provider owns it, the property is verified, the room is available for the
whole rental period, and no confirmed booking overlaps. It locks relevant
database rows during processing and creates a confirmed booking in a database
transaction.

### 2.6 Images and notifications

The image API handles profile, property, and room image operations. Image
objects are stored in Supabase Storage; image metadata and ordering are stored
in PostgreSQL.

The mobile app includes Expo notification permission/channel setup. The
backend does not currently implement notification sending, push-token
registration, email delivery, WebSockets, or a message queue. Permission setup
alone should not be described as a working push-notification delivery system.

## 3. Backend architecture

### Application entry point and API

`backend/app/main.py` creates the FastAPI application, defines request
validation models, configures CORS, includes the image router, and implements
the main renter, provider, matchmaking, negotiation, booking, and admin
routes. Important route groups include:

- `/api/agents/renter/...` — renter preferences
- `/api/agents/provider/...` — provider properties, rooms, negotiations, and
  bookings
- `/api/agents/matchmaking/{renter_id}` — matching and ranking
- `/api/agents/negotiation/...` — negotiation start and response
- `/api/agents/booking/...` — confirm an agreed negotiation as a booking
- `/api/images/...` — image management
- `/api/admin/...` — administrator operations
- `/health` — database connectivity health check

The main API module contains many route handlers and some direct SQL in
administrator operations. The core agent workflows use SQLAlchemy ORM queries.

### Agent modules

| Module | Responsibility |
| --- | --- |
| `backend/app/agents/renter_agent.py` | Validate, save, and retrieve renter preferences. |
| `backend/app/agents/provider_agent.py` | Retrieve provider properties, rooms, availability, and negotiation settings. |
| `backend/app/agents/matchmaking_agent.py` | Hard-filter rooms, calculate fit features, predict scores, and rank matches. |
| `backend/app/agents/negotiation_agent.py` | Validate offers, apply provider thresholds, and return rule-based counteroffers. |
| `backend/app/agents/booking_agent.py` | Validate agreed terms and availability, then create confirmed bookings. |

Each agent is instantiated by a FastAPI route handler with the request's
SQLAlchemy `Session`. There is no separate agent orchestration server or
inter-agent messaging service.

### Database and persistence

`backend/app/database.py` reads `DATABASE_URL`, creates a SQLAlchemy engine
and reusable session factory, and exposes `get_db()` as a FastAPI dependency.
PostgreSQL is accessed through SQLAlchemy and the psycopg driver. The engine is
configured with connection health checking and a bounded connection pool.

`backend/app/db_models.py` defines ORM models for users, properties, rooms,
images, availability, renter preferences, provider negotiation preferences,
negotiations, offers, bookings, and admin activity logs.
`backend/sql/schema.sql` contains the PostgreSQL schema. Apply that schema to
the target database before running the application; the application does not
automatically create the schema on startup.

### Authentication and external storage

`backend/app/auth.py` uses PyJWT to validate Supabase Auth access tokens and
loads the corresponding BoardPoint profile from PostgreSQL.
`backend/app/images.py` sends authenticated HTTP requests to Supabase Storage
using the configured service-role key. That key is a backend secret and must
not be placed in the mobile app or committed to source control.

## 4. Matchmaking model: method and training

### Tools

The training and inference pipeline uses:

- **Python** to run the scripts
- **NumPy** to generate reproducible synthetic values
- **pandas** to build/read the tabular dataset
- **scikit-learn** for the train/test split, Random Forest model, and metrics
- **joblib** to save and load the trained model

Exact Python dependency versions are listed in `backend/requirements.txt`.

### Synthetic dataset generation

`backend/train/generate_dataset.py` creates 1,000 synthetic renter-room
examples and writes `backend/data/matchmaking_training.csv`.

- A fixed NumPy seed (`42`) makes generation reproducible.
- Four preference priorities are sampled from a Dirichlet distribution and
  sum to 1.
- Rent, deposit, and lease fit values are sampled uniformly from 0 to 1.
- Inclusion fit is selected from 0, 1/3, 2/3, and 1.
- The target score is created directly from a weighted formula:

  ```text
  suitability_score =
      100 * (rent_fit * rent_priority
           + deposit_fit * deposit_priority
           + lease_fit * lease_priority
           + inclusion_fit * inclusion_priority)
  ```

These are synthetic training examples, not historical renter choices, bookings,
or expert-labelled suitability judgments. As a result, the model learns to
approximate the synthetic formula; its evaluation metrics do not by themselves
establish real-world recommendation quality.

### Model training and evaluation

`backend/train/train_model.py`:

1. Reads the generated CSV and checks the required columns and missing values.
2. Uses eight input features: four fit scores and four renter priority weights.
3. Uses `suitability_score` as the regression target.
4. Splits data into 80% training and 20% test sets, with `random_state=42`.
5. Fits `sklearn.ensemble.RandomForestRegressor` with 300 trees,
   `min_samples_leaf=2`, and `n_jobs=-1`.
6. Reports Mean Absolute Error (MAE), Root Mean Squared Error (RMSE), and
   R-squared (R²) on the held-out test split.
7. Prints feature importances and saves the fitted estimator to
   `backend/models/random_forest.joblib`.

At runtime, MatchmakingAgent loads this joblib file, constructs a pandas
DataFrame in the model's expected feature order, and calls `predict()`.
If eligible rooms exist but the model artifact is missing, the endpoint reports
an error instead of silently substituting another scoring method.

### Fit features used at runtime

The MatchmakingAgent calculates the following before prediction:

- **Rent fit:** normalized position within the renter's rent range; clamped to
  0–1.
- **Deposit fit:** `1 - (room deposit / renter maximum deposit)`; clamped to
  0–1, with a special case for a zero maximum.
- **Lease fit:** decreases with the distance from the preferred lease duration
  relative to the configured lease range; clamped to 0–1.
- **Inclusion fit:** count of included Wi-Fi, water, and electricity amenities
  divided by 3.

The four renter preference weights are passed alongside these scores.
Predictions are bounded to 0–100 for the API response.

## 5. Generate data and train the model

Run these commands from the `backend` directory in PowerShell. If the virtual
environment does not exist, create it first:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python train\generate_dataset.py
python train\train_model.py
```

The training script prints the dataset split sizes, MAE, RMSE, R², and feature
importances. It writes the model to `models\random_forest.joblib`. The runtime
currently loads that fixed path relative to the backend package; changing the
`.env.example` `MODEL_PATH` value alone does not change the path used by
MatchmakingAgent.

## 6. Configure and run the backend

Create `backend/.env` with the deployment's own values. Do not copy real
credentials into documentation or source control. The backend needs:

```dotenv
DATABASE_URL=postgresql://<user>:<password>@<host>:<port>/<database>
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<server-only-secret>
```

`DATABASE_URL` is required during database-module initialization.
`SUPABASE_URL` is required for backend token validation. The service-role key
is needed for image storage operations. Keep `.env` private.

With dependencies installed and the schema applied, run from `backend`:

```powershell
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

The root endpoint reports API status, `/health` checks PostgreSQL connectivity,
and FastAPI's interactive API documentation is available at `/docs` while the
server is running.

The current frontend API client uses `http://127.0.0.1:8000` as its base URL.
That address works for a client running on the same host; a physical phone
usually needs the development computer's reachable LAN address and a matching
network/CORS configuration.

## 7. Current implementation boundaries

- Matchmaking uses a **Random Forest Regressor** after deterministic hard
  filtering.
- Negotiation uses **threshold checks and fixed counteroffer rules**, not
  utility functions. Provider negotiation weights are stored and exposed but
  are not used to calculate negotiation utility. The current negotiable
  rent/deposit calculation resolves to the provider minimum when the renter's
  offer is below that minimum.
- Training labels are generated synthetically from the weighted-fit formula.
- Agents run inside FastAPI and share request-scoped database sessions.
- The backend uses PostgreSQL, SQLAlchemy, Supabase Auth, and Supabase Storage.
- The backend does not currently provide push notification delivery,
  WebSockets, a cache such as Redis, or a task/message queue.
- The training pipeline reports regression metrics, but no real-world outcome
  dataset or online model-retraining pipeline is implemented.
