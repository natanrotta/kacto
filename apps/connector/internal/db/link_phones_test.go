package db

import (
	"os"
	"testing"

	"github.com/google/uuid"
	"go.mau.fi/whatsmeow/types"
	waLog "go.mau.fi/whatsmeow/util/log"
)

// learn is what the session does when WhatsApp tells whose LID a phone is.
func learn(t *testing.T, d *DB, deviceID, lid, phone string) {
	t.Helper()
	if err := d.SaveLIDPhones(t.Context(), deviceID, []LIDPhone{{lid, phone}}); err != nil {
		t.Fatal(err)
	}
}

func linkPhones(t *testing.T, d *DB, deviceID string) int {
	t.Helper()
	linked, err := d.LinkKnownPhones(t.Context(), deviceID, 100)
	if err != nil {
		t.Fatal(err)
	}
	return linked
}

const phoneOf = `
	SELECT COALESCE(string_agg(i.external_id, ','), '') FROM chat c
	JOIN messaging_identity i ON i.contact_id = c.contact_id AND i.channel = 'WHATSAPP_WEB'
		AND i.identifier_type = 'PHONE'
	WHERE c.device_id = $1 AND c.jid = $2`

func TestAPersonKnownByTheLIDGetsThePhoneLater(t *testing.T) {
	d, deviceID := testDB(t)
	if err := d.SaveMessage(t.Context(), deviceID, inbound("A1", "7001@lid", "")); err != nil {
		t.Fatal(err)
	}
	learn(t, d, deviceID, "7002", "5511977770002") // somebody else's
	if n := linkPhones(t, d, deviceID); n != 0 {
		t.Fatalf("linked %d with nothing known", n)
	}
	learn(t, d, deviceID, "7001", "5511977770001")
	if n := linkPhones(t, d, deviceID); n != 1 {
		t.Fatalf("linked %d", n)
	}
	if phone := one[string](t, d, phoneOf, deviceID, "7001@lid"); phone != "5511977770001" {
		t.Errorf("the phone is %q", phone)
	}
	if n := linkPhones(t, d, deviceID); n != 0 {
		t.Errorf("linked %d again", n)
	}
}

func TestAPhoneLearnedLaterJoinsThePhonesChat(t *testing.T) {
	d, deviceID := testDB(t)
	if err := d.SaveMessage(t.Context(), deviceID, inbound("A1", "7003@lid", "")); err != nil {
		t.Fatal(err)
	}
	if err := d.SaveMessage(t.Context(), deviceID, inbound("A2", "5511977770003@s.whatsapp.net", "5511977770003")); err != nil {
		t.Fatal(err)
	}
	learn(t, d, deviceID, "7003", "5511977770003")
	linkPhones(t, d, deviceID)
	if jids := one[string](t, d, `SELECT string_agg(jid, ',') FROM chat WHERE device_id = $1`, deviceID); jids != "7003@lid" {
		t.Errorf("the chats: %s", jids)
	}
	if n := one[int](t, d, `SELECT count(*)::int FROM message WHERE device_id = $1`, deviceID); n != 2 {
		t.Errorf("%d messages kept", n)
	}
	if n := contactsOf(t, d, deviceID); n != 1 {
		t.Errorf("%d contacts", n)
	}
}

func TestADeletedChatGetsNoPhone(t *testing.T) {
	d, deviceID := testDB(t)
	if err := d.SaveMessage(t.Context(), deviceID, inbound("A1", "7004@lid", "")); err != nil {
		t.Fatal(err)
	}
	exec(t, d, `UPDATE chat SET deleted_at = now() WHERE device_id = $1`, deviceID)
	learn(t, d, deviceID, "7004", "5511977770004")
	if n := linkPhones(t, d, deviceID); n != 0 {
		t.Errorf("linked %d", n)
	}
}

func TestAMemberIsOnePersonByTwoAddresses(t *testing.T) {
	d, deviceID := testDB(t)
	member := Chat{JID: "7005@lid", Phone: "5511977770005"}
	for id, sender := range map[string]string{"G1": "7005@lid", "G2": "5511977770005@s.whatsapp.net"} {
		m := inbound(id, "1203@g.us", "")
		m.Chat.IsGroup, m.SenderJID, m.Member = true, sender, member
		if err := d.SaveMessage(t.Context(), deviceID, m); err != nil {
			t.Fatal(err)
		}
		if kept := one[string](t, d, `SELECT sender_jid FROM message WHERE device_id = $1 AND wa_message_id = $2`, deviceID, id); kept != sender {
			t.Errorf("%s: the address it arrived by is %q", id, kept)
		}
	}
	if who := one[string](t, d, `
		SELECT string_agg(DISTINCT member_jid || ':' || member_phone, ',') FROM message WHERE device_id = $1`, deviceID); who != "7005@lid:5511977770005" {
		t.Errorf("the members: %s", who)
	}
	// They edit, from the LID, what they wrote from the phone.
	if err := d.ApplyChange(t.Context(), deviceID, MessageChange{
		ChatJID: "1203@g.us", WaID: "G2", Kind: "edited", Text: "novo", At: inbound("", "", "").SentAt,
		Authors: []string{"7005@lid"},
	}); err != nil {
		t.Fatal(err)
	}
	if !one[bool](t, d, `SELECT edited_at IS NOT NULL FROM message WHERE device_id = $1 AND wa_message_id = 'G2'`, deviceID) {
		t.Error("the edit was refused")
	}
}

func phoneOfLID(t *testing.T, d *DB, deviceID, lid string) string {
	t.Helper()
	phone, err := d.PhoneOfLID(t.Context(), deviceID, lid)
	if err != nil {
		t.Fatal(err)
	}
	return phone
}

func TestAPhoneToldToOneAccountIsNotKnownByAnother(t *testing.T) {
	d, deviceID := testDB(t)
	stranger, accountID := uuid.NewString(), uuid.NewString()
	exec(t, d, `INSERT INTO account (id, name, updated_at) VALUES ($1, 'other', now())`, accountID)
	exec(t, d, `INSERT INTO device (id, account_id, name, signing_secret, updated_at) VALUES ($1, $2, 'other', 's', now())`, stranger, accountID)
	t.Cleanup(func() { exec(t, d, `DELETE FROM account WHERE id = $1`, accountID) })

	// whatsmeow's own map has it, whoever was told.
	keys, err := OpenKeyStore(t.Context(), os.Getenv("CONNECTOR_TEST_DATABASE_URL"), waLog.Noop)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = keys.Close() }()
	if err := keys.LIDMap.PutLIDMapping(t.Context(),
		types.NewJID("7006", types.HiddenUserServer), types.NewJID("5511977770006", types.DefaultUserServer)); err != nil {
		t.Fatal(err)
	}
	learn(t, d, stranger, "7006", "5511977770006")

	if err := d.SaveMessage(t.Context(), deviceID, inbound("A1", "7006@lid", "")); err != nil {
		t.Fatal(err)
	}
	if n := linkPhones(t, d, deviceID); n != 0 {
		t.Errorf("linked %d by what another account was told", n)
	}
	if phone := phoneOfLID(t, d, deviceID, "7006"); phone != "" {
		t.Errorf("knows the phone %s", phone)
	}
	if phone := phoneOfLID(t, d, stranger, "7006"); phone != "5511977770006" {
		t.Errorf("the account that was told knows %q", phone)
	}
	// With the phone among its contacts, the pair tells it nothing new.
	if err := d.SaveMessage(t.Context(), deviceID, inbound("A2", "5511977770006@s.whatsapp.net", "5511977770006")); err != nil {
		t.Fatal(err)
	}
	if phone := phoneOfLID(t, d, deviceID, "7006"); phone != "5511977770006" {
		t.Errorf("knows %q of a contact's phone", phone)
	}
}

func TestAPhoneIsOfTheLastLIDItWasToldOf(t *testing.T) {
	d, deviceID := testDB(t)
	learn(t, d, deviceID, "7007", "5511977770007")
	learn(t, d, deviceID, "7008", "5511977770007")
	if old, now := phoneOfLID(t, d, deviceID, "7007"), phoneOfLID(t, d, deviceID, "7008"); old != "" || now != "5511977770007" {
		t.Errorf("old %q, now %q", old, now)
	}
	learn(t, d, deviceID, "7008", "5511977770009")
	if phone := phoneOfLID(t, d, deviceID, "7008"); phone != "5511977770009" {
		t.Errorf("the phone is %q", phone)
	}
}
