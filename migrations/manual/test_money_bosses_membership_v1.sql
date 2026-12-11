-- Run ONLY in an isolated staging DB after money_bosses_membership_v1.sql.
-- All synthetic records roll back; no real Shopify, CRM, or email calls.
BEGIN;
DO $$
DECLARE
  a text := 'gid://shopify/Customer/900000000000001';
  b text := 'gid://shopify/Customer/900000000000002';
  a_key uuid;
  b_key uuid;
  rejected boolean := false;
BEGIN
  INSERT INTO money_bosses.customers(shopify_customer_gid,shopify_updated_at,culture_club_interest)
    VALUES(a,now(),true),(b,now(),true);
  BEGIN
    PERFORM money_bosses.issue_one(a,1);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Culture Club interest and verified identity required' THEN RAISE; END IF;
    rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'Unverified customer unexpectedly issued'; END IF;
  UPDATE money_bosses.customers SET identity_verified_at=now(),identity_verification_method='owner_verified_test'
    WHERE shopify_customer_gid IN(a,b);
  a_key := money_bosses.issue_one(a,1);
  IF a_key IS DISTINCT FROM money_bosses.issue_one(a,1) THEN RAISE EXCEPTION 'Repeated issuance created another identity'; END IF;
  b_key := money_bosses.issue_one(b,1);
  IF a_key = b_key OR a_key IS NULL OR b_key IS NULL THEN RAISE EXCEPTION 'Member identities not isolated'; END IF;
  IF (SELECT count(*) FROM money_bosses.memberships WHERE shopify_customer_gid IN(a,b)) <> 2 THEN RAISE EXCEPTION 'Duplicate membership'; END IF;
  IF (SELECT count(*) FROM money_bosses.membership_events e JOIN money_bosses.memberships m ON m.id=e.membership_id WHERE m.shopify_customer_gid IN(a,b)) <> 2 THEN RAISE EXCEPTION 'Duplicate issuance audit event'; END IF;
  rejected := false;
  BEGIN
    INSERT INTO money_bosses.customers(shopify_customer_gid,shopify_shop_gid,shopify_updated_at)
      VALUES('gid://shopify/Customer/900000000000003','gid://shopify/Shop/1',now());
  EXCEPTION WHEN check_violation THEN rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'Wrong shop accepted'; END IF;
  UPDATE money_bosses.memberships SET status='revoked' WHERE shopify_customer_gid=a;
  rejected := false;
  BEGIN
    PERFORM money_bosses.issue_one(a,1);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Membership requires separate review' THEN RAISE; END IF;
    rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'Revoked membership reissued'; END IF;
END;
$$;
ROLLBACK;
