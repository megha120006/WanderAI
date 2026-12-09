-- WanderAI Initial PostgreSQL / Supabase Schema Migration
-- Creates trips, places, and itinerary_items tables with strict validation
-- constraints, relational foreign keys, updated_at trigger, and Row Level Security (RLS).

-- Enable UUID generation helper if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. Helper Trigger Function for Automatic updated_at Timestamps
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. Table: public.trips
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  source_city TEXT NOT NULL,
  destination TEXT NOT NULL,
  departure_date DATE NOT NULL,
  return_date DATE NOT NULL,
  budget_paise BIGINT NOT NULL,
  number_of_travellers INTEGER NOT NULL DEFAULT 1,
  travel_mode TEXT NULL,
  travel_preferences TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Validation constraints
  CONSTRAINT trips_source_city_not_blank CHECK (length(btrim(source_city)) > 0),
  CONSTRAINT trips_destination_not_blank CHECK (length(btrim(destination)) > 0),
  CONSTRAINT trips_budget_paise_non_negative CHECK (budget_paise >= 0),
  CONSTRAINT trips_travellers_min_one CHECK (number_of_travellers >= 1),
  CONSTRAINT trips_dates_valid CHECK (return_date >= departure_date)
);

DROP TRIGGER IF EXISTS trg_trips_set_updated_at ON public.trips;
CREATE TRIGGER trg_trips_set_updated_at
  BEFORE UPDATE ON public.trips
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================================
-- 3. Table: public.places
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.places (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  country TEXT NULL,
  category TEXT NULL,
  description TEXT NULL,
  estimated_cost_paise BIGINT NOT NULL DEFAULT 0,
  image_url TEXT NULL,
  latitude DOUBLE PRECISION NULL,
  longitude DOUBLE PRECISION NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Validation constraints
  CONSTRAINT places_name_not_blank CHECK (length(btrim(name)) > 0),
  CONSTRAINT places_city_not_blank CHECK (length(btrim(city)) > 0),
  CONSTRAINT places_estimated_cost_non_negative CHECK (estimated_cost_paise >= 0)
);

-- ============================================================================
-- 4. Table: public.itinerary_items
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.itinerary_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  place_id UUID NULL REFERENCES public.places(id) ON DELETE SET NULL,
  activity_name TEXT NOT NULL,
  visit_date DATE NOT NULL,
  start_time TIME NULL,
  end_time TIME NULL,
  estimated_cost_paise BIGINT NOT NULL DEFAULT 0,
  notes TEXT NULL,
  sequence_number INTEGER NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Validation constraints
  CONSTRAINT itinerary_items_activity_not_blank CHECK (length(btrim(activity_name)) > 0),
  CONSTRAINT itinerary_items_cost_non_negative CHECK (estimated_cost_paise >= 0),
  CONSTRAINT itinerary_items_time_order_valid CHECK (
    start_time IS NULL OR end_time IS NULL OR end_time > start_time
  ),
  CONSTRAINT itinerary_items_sequence_positive CHECK (
    sequence_number IS NULL OR sequence_number >= 1
  )
);

-- ============================================================================
-- 5. Indexes for Common Query Patterns
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_trips_user_id
  ON public.trips(user_id);

CREATE INDEX IF NOT EXISTS idx_trips_departure_date
  ON public.trips(departure_date);

CREATE INDEX IF NOT EXISTS idx_places_city_category
  ON public.places(city, category);

CREATE INDEX IF NOT EXISTS idx_itinerary_items_trip_visit_seq
  ON public.itinerary_items(trip_id, visit_date, sequence_number);

CREATE INDEX IF NOT EXISTS idx_itinerary_items_place_id
  ON public.itinerary_items(place_id);

-- ============================================================================
-- 6. Row Level Security (RLS)
-- ============================================================================
-- RLS is enabled on every table. Authenticated users can only access trips
-- where trips.user_id = auth.uid(). Anonymous development access is scoped
-- strictly to unowned draft rows (user_id IS NULL AND auth.uid() IS NULL) so
-- authenticated users' trips remain isolated at all times.
-- Before production launch with mandatory login, drop the *_dev_anon policies.

ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itinerary_items ENABLE ROW LEVEL SECURITY;

-- ---- Places Policies ----
-- Publicly readable curated places; writes restricted to service_role only.
DROP POLICY IF EXISTS "places_public_read" ON public.places;
CREATE POLICY "places_public_read"
  ON public.places
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- ---- Trips Policies (Authenticated Ownership) ----
DROP POLICY IF EXISTS "trips_auth_select_own" ON public.trips;
CREATE POLICY "trips_auth_select_own"
  ON public.trips
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "trips_auth_insert_own" ON public.trips;
CREATE POLICY "trips_auth_insert_own"
  ON public.trips
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "trips_auth_update_own" ON public.trips;
CREATE POLICY "trips_auth_update_own"
  ON public.trips
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "trips_auth_delete_own" ON public.trips;
CREATE POLICY "trips_auth_delete_own"
  ON public.trips
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- ---- Trips Policies (Development Preview Only: Unauthenticated Drafts) ----
-- Allows creating/viewing/updating/deleting unowned draft trips (user_id IS NULL)
-- during pre-auth local/preview development without exposing any user's rows.
DROP POLICY IF EXISTS "trips_dev_anon_select" ON public.trips;
CREATE POLICY "trips_dev_anon_select"
  ON public.trips
  FOR SELECT
  TO anon
  USING (user_id IS NULL);

DROP POLICY IF EXISTS "trips_dev_anon_insert" ON public.trips;
CREATE POLICY "trips_dev_anon_insert"
  ON public.trips
  FOR INSERT
  TO anon
  WITH CHECK (user_id IS NULL);

DROP POLICY IF EXISTS "trips_dev_anon_update" ON public.trips;
CREATE POLICY "trips_dev_anon_update"
  ON public.trips
  FOR UPDATE
  TO anon
  USING (user_id IS NULL)
  WITH CHECK (user_id IS NULL);

DROP POLICY IF EXISTS "trips_dev_anon_delete" ON public.trips;
CREATE POLICY "trips_dev_anon_delete"
  ON public.trips
  FOR DELETE
  TO anon
  USING (user_id IS NULL);

-- ---- Itinerary Items Policies (Parent Trip Ownership) ----
DROP POLICY IF EXISTS "itinerary_items_auth_select_own" ON public.itinerary_items;
CREATE POLICY "itinerary_items_auth_select_own"
  ON public.itinerary_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.trips t
      WHERE t.id = itinerary_items.trip_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "itinerary_items_auth_insert_own" ON public.itinerary_items;
CREATE POLICY "itinerary_items_auth_insert_own"
  ON public.itinerary_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.trips t
      WHERE t.id = itinerary_items.trip_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "itinerary_items_auth_update_own" ON public.itinerary_items;
CREATE POLICY "itinerary_items_auth_update_own"
  ON public.itinerary_items
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.trips t
      WHERE t.id = itinerary_items.trip_id
        AND t.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.trips t
      WHERE t.id = itinerary_items.trip_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "itinerary_items_auth_delete_own" ON public.itinerary_items;
CREATE POLICY "itinerary_items_auth_delete_own"
  ON public.itinerary_items
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.trips t
      WHERE t.id = itinerary_items.trip_id
        AND t.user_id = auth.uid()
    )
  );

-- Development preview policy for unowned draft trip itinerary items
DROP POLICY IF EXISTS "itinerary_items_dev_anon_all" ON public.itinerary_items;
CREATE POLICY "itinerary_items_dev_anon_all"
  ON public.itinerary_items
  FOR ALL
  TO anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.trips t
      WHERE t.id = itinerary_items.trip_id
        AND t.user_id IS NULL
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.trips t
      WHERE t.id = itinerary_items.trip_id
        AND t.user_id IS NULL
    )
  );
