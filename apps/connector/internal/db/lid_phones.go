package db

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
)

// LIDPhone is whose LID a phone is, as WhatsApp told: the user of each JID.
type LIDPhone struct{ LID, Phone string }

// SaveLIDPhones keeps what WhatsApp told a number of the account. The newest
// wins: a phone is of one LID at a time.
func (d *DB) SaveLIDPhones(ctx context.Context, deviceID string, pairs []LIDPhone) error {
	lids, phones := make([]string, 0, len(pairs)), make([]string, 0, len(pairs))
	for _, p := range pairs {
		lids, phones = append(lids, p.LID), append(phones, p.Phone)
	}
	return ignoreGone(d.inTx(ctx, func(tx pgx.Tx) error {
		// One writer of the account at a time: two could each keep the phone.
		if _, err := tx.Exec(ctx, `
			SELECT pg_advisory_xact_lock(hashtextextended('lid-phones:' || account_id, 0))
			FROM device WHERE id = $1`, deviceID); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			DELETE FROM account_lid_phone k
			USING device d, unnest($2::text[], $3::text[]) AS p(lid, phone)
			WHERE d.id = $1 AND k.account_id = d.account_id AND k.phone = p.phone AND k.lid <> p.lid`,
			deviceID, lids, phones); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `
			INSERT INTO account_lid_phone (account_id, lid, phone)
			SELECT DISTINCT ON (p.lid) d.account_id, p.lid, p.phone
			FROM device d, unnest($2::text[], $3::text[]) WITH ORDINALITY AS p(lid, phone, n)
			WHERE d.id = $1
			ORDER BY p.lid, p.n DESC
			ON CONFLICT (account_id, lid) DO UPDATE SET phone = EXCLUDED.phone, updated_at = now()
			WHERE account_lid_phone.phone <> EXCLUDED.phone`, deviceID, lids, phones)
		return err
	}))
}

// PhoneOfLID is the phone of a LID as the account may know it: told to one of
// its numbers or, from whatsmeow's map (of every account), one that a contact of
// it already has. "" when it does not know.
func (d *DB) PhoneOfLID(ctx context.Context, deviceID, lid string) (string, error) {
	var phone string
	err := d.pool.QueryRow(ctx, `
		SELECT COALESCE(
			(SELECT k.phone FROM account_lid_phone k WHERE k.account_id = d.account_id AND k.lid = $2),
			(SELECT m.pn FROM `+KeySchema+`.whatsmeow_lid_map m
			 WHERE m.lid = $2 AND EXISTS (
				SELECT 1 FROM messaging_identity i
				WHERE i.account_id = d.account_id AND i.channel = 'WHATSAPP_WEB'
					AND i.identifier_type = 'PHONE' AND i.scope = ''
					AND i.external_id = ANY(phone_forms(m.pn)))),
			'')
		FROM device d WHERE d.id = $1`, deviceID, lid).Scan(&phone)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	return phone, err
}

// LinkKnownPhones gives their phone to the people known only by their LID, when
// WhatsApp told the pair somewhere else than in a message of theirs (the
// history, a group). It never asks WhatsApp. Returns how many chats it linked,
// at most limit; one that fails is skipped, not the rest.
func (d *DB) LinkKnownPhones(ctx context.Context, deviceID string, limit int) (int, error) {
	rows, err := d.pool.Query(ctx, `
		SELECT c.jid, k.phone FROM chat c
		JOIN account_lid_phone k ON k.account_id = c.account_id AND k.lid = split_part(c.jid, '@', 1)
		WHERE c.device_id = $1 AND c.jid LIKE '%@lid' AND NOT c.is_group AND c.deleted_at IS NULL
			AND NOT EXISTS (
				SELECT 1 FROM messaging_identity i
				WHERE i.contact_id = c.contact_id AND i.channel = 'WHATSAPP_WEB'
					AND i.identifier_type = 'PHONE')
		ORDER BY k.updated_at DESC, c.id LIMIT $2`, deviceID, limit)
	if err != nil {
		return 0, err
	}
	type found struct{ JID, Phone string }
	chats, err := pgx.CollectRows(rows, pgx.RowToStructByPos[found])
	if err != nil {
		return 0, err
	}
	const maxFailuresInARow = 20 // the database, not the chats
	linked, inARow := 0, 0
	var first error
	for _, c := range chats {
		done, err := d.linkPhone(ctx, deviceID, Chat{JID: c.JID, Phone: c.Phone})
		if err == nil {
			inARow = 0
			if done {
				linked++
			}
			continue
		}
		if first == nil {
			first = fmt.Errorf("linking a phone: %w", err)
		}
		if inARow++; inARow >= maxFailuresInARow || ctx.Err() != nil {
			break
		}
	}
	return linked, first
}

// linkPhone links a chat that exists to the person of the phone, as a message
// with both would. False when there is nothing to link any more.
func (d *DB) linkPhone(ctx context.Context, deviceID string, chat Chat) (bool, error) {
	done := false
	err := d.inInboundTx(ctx, deviceID, func(tx pgx.Tx) error {
		done = false
		if err := lockPerson(ctx, tx, deviceID, chat); err != nil {
			return err
		}
		if err := mergePhoneChat(ctx, tx, deviceID, chat); err != nil {
			return err
		}
		var stored storedChat
		err := tx.QueryRow(ctx, `
			SELECT id, account_id, jid FROM chat
			WHERE device_id = $1 AND jid = $2 AND deleted_at IS NULL FOR UPDATE`,
			deviceID, chat.JID).Scan(&stored.ID, &stored.AccountID, &stored.JID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // deleted meanwhile
		}
		if err != nil {
			return err
		}
		if stored, err = linkChatContact(ctx, tx, stored, chat); err != nil {
			return err
		}
		done = true
		_, err = tx.Exec(ctx, `SELECT live_event($1, 'chat.updated', $2, $3, NULL)`,
			stored.AccountID, deviceID, stored.ID)
		return err
	})
	return done && err == nil, err
}
