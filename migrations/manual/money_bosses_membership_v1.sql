-- Staging foundation only. Apply explicitly to an isolated PostgreSQL database.
-- Shopify is authoritative for customer identity; email is never a membership key.
BEGIN;
CREATE SCHEMA money_bosses;
REVOKE ALL ON SCHEMA money_bosses FROM PUBLIC;

CREATE TABLE money_bosses.customers (
  shopify_customer_gid text PRIMARY KEY CHECK (shopify_customer_gid ~ '^gid://shopify/Customer/[0-9]+$'),
  shopify_shop_gid text NOT NULL DEFAULT 'gid://shopify/Shop/79479046218'
    CHECK (shopify_shop_gid = 'gid://shopify/Shop/79479046218'),
  email text,
  display_name text,
  culture_club_interest boolean NOT NULL DEFAULT false,
  marketing_state text NOT NULL DEFAULT 'UNKNOWN',
  marketing_updated_at timestamptz,
  shopify_updated_at timestamptz NOT NULL,
  identity_verified_at timestamptz,
  identity_verification_method text CHECK (identity_verification_method IN ('shopify_authenticated_session','owner_verified_test')),
  hubspot_contact_id text,
  hubspot_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((identity_verified_at IS NULL) = (identity_verification_method IS NULL))
);

CREATE TABLE money_bosses.memberships (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member_key uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  shopify_customer_gid text NOT NULL UNIQUE REFERENCES money_bosses.customers(shopify_customer_gid),
  tier text NOT NULL DEFAULT 'premium_member' CHECK(tier = 'premium_member'),
  card_artwork_version text NOT NULL DEFAULT 'premium-member-v1',
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','suspended','revoked')),
  issued_at timestamptz,
  approved_by_admin_id integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'active' OR (issued_at IS NOT NULL AND approved_by_admin_id IS NOT NULL))
);

CREATE TABLE money_bosses.membership_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  membership_id bigint NOT NULL REFERENCES money_bosses.memberships(id),
  event_type text NOT NULL CHECK(event_type IN ('issued','suspended','revoked','reinstated')),
  admin_actor_id integer NOT NULL CHECK(admin_actor_id > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE money_bosses.crm_sync_queue (
  shopify_customer_gid text PRIMARY KEY REFERENCES money_bosses.customers(shopify_customer_gid) ON DELETE CASCADE,
  source_updated_at timestamptz NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','processing','synced','error')),
  attempt_count integer NOT NULL DEFAULT 0 CHECK(attempt_count >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error_code text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Call ONLY after an authenticated owner/admin explicitly approves an individual.
-- This is not exposed to any public route. Repeated approval cannot issue a second card.
CREATE FUNCTION money_bosses.issue_one(p_customer_gid text, p_admin_id integer)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE customer money_bosses.customers%ROWTYPE;
DECLARE member money_bosses.memberships%ROWTYPE;
BEGIN
  IF p_admin_id IS NULL OR p_admin_id <= 0 THEN RAISE EXCEPTION 'Authenticated admin required'; END IF;
  SELECT * INTO customer FROM money_bosses.customers WHERE shopify_customer_gid = p_customer_gid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Customer not found'; END IF;
  IF NOT customer.culture_club_interest OR customer.identity_verified_at IS NULL THEN
    RAISE EXCEPTION 'Culture Club interest and verified identity required';
  END IF;
  INSERT INTO money_bosses.memberships(shopify_customer_gid)
    VALUES(p_customer_gid) ON CONFLICT(shopify_customer_gid) DO NOTHING;
  SELECT * INTO member FROM money_bosses.memberships WHERE shopify_customer_gid = p_customer_gid FOR UPDATE;
  IF member.status = 'active' THEN RETURN member.member_key; END IF;
  IF member.status <> 'pending' THEN RAISE EXCEPTION 'Membership requires separate review'; END IF;
  UPDATE money_bosses.memberships SET status='active', issued_at=now(), approved_by_admin_id=p_admin_id, updated_at=now()
    WHERE id=member.id;
  INSERT INTO money_bosses.membership_events(membership_id,event_type,admin_actor_id) VALUES(member.id,'issued',p_admin_id);
  RETURN member.member_key;
END;
$$;
REVOKE ALL ON ALL TABLES IN SCHEMA money_bosses FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA money_bosses FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA money_bosses FROM PUBLIC;
COMMIT;
