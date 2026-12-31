BEGIN;
SET LOCAL lock_timeout='5s';
-- A provider conflict must not create a provisional contact, expose another
-- person's history or disappear on acknowledgement. Private, never relayed.
CREATE TABLE inbound_review (
  device_id text NOT NULL,
  account_id text NOT NULL,
  type device_type NOT NULL,
  external_id text NOT NULL,
  reason text NOT NULL,
  envelope text NOT NULL,
  occurred_at timestamp(3) NOT NULL,
  created_at timestamp(3) NOT NULL DEFAULT now(),
  PRIMARY KEY(device_id,external_id),
  FOREIGN KEY(device_id,type,account_id) REFERENCES device(id,type,account_id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX inbound_review_account_id_created_at_idx ON inbound_review(account_id,created_at);
ALTER TABLE chat ADD COLUMN retired_jid text;
CREATE FUNCTION crm_save_address() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL AND OLD.jid IS NOT NULL AND NEW.jid IS NULL THEN
    NEW.retired_jid := OLD.jid;
  ELSIF NEW.deleted_at IS NULL THEN
    NEW.retired_jid := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER chat_retired_address BEFORE UPDATE OF jid,deleted_at ON chat
FOR EACH ROW EXECUTE FUNCTION crm_save_address();

-- Called only for first deliveries of direct inbound messages. The caller
-- owns the external ID lock. Business/identity locks precede chat/contact.
CREATE FUNCTION crm_inbound_route(p_device text,p_external text,p_strong text,p_phone text,
    p_jid text,p_at timestamp,p_envelope text)
RETURNS text LANGUAGE plpgsql SET search_path=public AS $$
DECLARE
  dev record;
  channel_key messaging_channel;
  identifier messaging_identifier_type;
  weak messaging_identifier_type;
  digits text := NULLIF(regexp_replace(coalesce(p_phone,''),'\D','','g'),'');
  strong text := nullif(btrim(p_strong),'');
  live record;
  owner_id text;
  owner record;
  prior record;
  held text;
  current_time_utc timestamp := timezone('utc',clock_timestamp());
BEGIN
  SELECT d.id,d.account_id,d.type INTO dev FROM device d
    JOIN account a ON a.id=d.account_id AND a.deleted_at IS NULL
    WHERE d.id=p_device AND d.deleted_at IS NULL AND NOT d.is_notifier
    FOR SHARE OF d;
  IF NOT FOUND THEN RETURN 'ordinary'; END IF;
  IF EXISTS(SELECT 1 FROM inbound_review WHERE device_id=p_device AND external_id=p_external)
    THEN RETURN 'held'; END IF;
  channel_key := chat_channel(dev.type);
  CASE dev.type
    WHEN 'WHATSAPP' THEN identifier:='LID'; weak:='PHONE';
    WHEN 'WHATSAPP_OFFICIAL' THEN identifier:='BSUID'; weak:='PHONE';
      PERFORM 1 FROM whatsapp_official_account a JOIN device_whatsapp_official o
        ON o.official_account_id=a.id WHERE o.device_id=p_device FOR SHARE OF a;
    ELSE identifier:='IGSID'; weak:='IG_USERNAME'; digits:=NULL;
  END CASE;
  <<routing>>
  DECLARE
    scoped text := device_identity_scope(p_device);
  BEGIN
    IF scoped IS NULL THEN held:='missing_scope'; EXIT routing; END IF;
    IF dev.type='WHATSAPP_OFFICIAL' THEN
      PERFORM pg_advisory_xact_lock_shared(hashtextextended('official-business:'||dev.account_id||':'||scoped,0));
    END IF;
    PERFORM lock_person_keys(dev.account_id,channel_key,identifier,scoped,strong,NULL,weak,digits,digits);
    SELECT * INTO live FROM person_live_contacts(dev.account_id,channel_key,identifier,scoped,strong,weak,digits,digits);
    SELECT i.contact_id INTO owner_id FROM messaging_identity i
      WHERE i.account_id=dev.account_id AND i.channel=channel_key AND i.identifier_type=identifier
        AND i.scope=scoped AND i.external_id=strong;
    IF owner_id IS NOT NULL AND live.weak_contact IS NOT NULL AND owner_id<>live.weak_contact THEN
      held:='identity_conflict'; EXIT routing;
    END IF;
    IF owner_id IS NULL THEN
      -- A phone alone can identify an active CRM record. It can never
      -- authorize a return to the history of a retired contact.
      IF live.weak_contact IS NULL AND EXISTS (
        SELECT 1 FROM person_deleted_contacts(dev.account_id,channel_key,identifier,scoped,strong,weak,digits,digits) x
        JOIN contact p ON p.id=x.contact_id WHERE p.deletion_id IS NULL OR p_at IS NULL OR p_at<=p.deleted_at OR p.deleted_at>current_time_utc-interval '720 hours'
      ) THEN held:='unverified_return'; EXIT routing; END IF;
      owner_id:=live.weak_contact;
      IF owner_id IS NULL THEN
        IF EXISTS (SELECT 1 FROM person_deleted_contacts(dev.account_id,channel_key,identifier,scoped,strong,weak,digits,digits)) THEN
          PERFORM release_deleted_chats(p_device,p_jid,digits,NULL,NULL,NULL);
          RETURN 'fresh';
        END IF;
        RETURN 'ordinary';
      END IF;
    END IF;
    SELECT id,deleted_at,deletion_id,jid INTO prior FROM chat WHERE account_id=dev.account_id AND contact_id=owner_id AND device_id=p_device
      ORDER BY deleted_at DESC NULLS FIRST,id LIMIT 1 FOR UPDATE;
    IF prior.id IS NOT NULL AND prior.deleted_at IS NULL AND live.strong_contact=owner_id THEN RETURN 'ordinary'; END IF;
    SELECT id,deleted_at,deletion_id,merged_into_id,email INTO owner FROM contact WHERE id=owner_id AND account_id=dev.account_id FOR UPDATE;
    IF NOT FOUND OR owner.merged_into_id IS NOT NULL THEN held:='identity_changed'; EXIT routing; END IF;
    IF owner.deleted_at IS NULL AND prior.deleted_at IS NULL THEN RETURN 'ordinary'; END IF;
    IF p_at IS NULL OR p_at > current_time_utc + interval '5 minutes' OR
       p_at <= GREATEST(owner.deleted_at, prior.deleted_at) THEN
      held:='unverified_time'; EXIT routing;
    END IF;
    IF owner.deleted_at IS NOT NULL THEN
      IF owner.deletion_id IS NULL THEN held:='legacy'; EXIT routing; END IF;
      IF owner.deleted_at<=timezone('utc',clock_timestamp())-interval '720 hours' THEN
        PERFORM release_deleted_chats(p_device,p_jid,digits,NULL,NULL,NULL);
        RETURN 'fresh';
      END IF;
      IF strong IS NULL OR EXISTS (
        SELECT 1 FROM contact p WHERE p.account_id=dev.account_id AND p.email=owner.email AND p.deleted_at IS NULL
      ) THEN held:='identity_conflict'; EXIT routing; END IF;
      UPDATE contact SET deleted_at=NULL,updated_at=now() WHERE id=owner.id AND account_id=dev.account_id;
      IF prior.deleted_at IS NOT NULL AND prior.deletion_id=owner.deletion_id AND
           (dev.type<>'WHATSAPP' OR prior.jid=p_jid) THEN
        UPDATE chat SET deleted_at=NULL,updated_at=now(),assignee_agent_id=NULL,assignee_user_id=NULL
          WHERE id=prior.id AND account_id=dev.account_id;
      END IF;
      INSERT INTO account_event(id,account_id,contact_id,type,source,payload,occurred_at)
      VALUES(gen_random_uuid()::text,dev.account_id,owner.id,'contact.reactivated','system',
        jsonb_build_object('deletionId',owner.deletion_id),clock_timestamp());
    END IF;
    PERFORM release_deleted_chats(p_device,p_jid,digits,NULL,NULL,NULL);
    RETURN 'fresh';
  EXCEPTION WHEN unique_violation THEN
    held:='concurrent_claim';
  END routing;
  INSERT INTO inbound_review(device_id,account_id,type,external_id,reason,envelope,occurred_at)
    VALUES(p_device,dev.account_id,dev.type,p_external,held,p_envelope,coalesce(p_at,current_time_utc))
    ON CONFLICT DO NOTHING;
  RETURN 'held';
END $$;
COMMIT;
