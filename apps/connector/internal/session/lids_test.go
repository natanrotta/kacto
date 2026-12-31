package session

import (
	"testing"

	"go.mau.fi/whatsmeow/store"
	"go.mau.fi/whatsmeow/types"

	"kacto/connector/internal/wa"
)

func TestTheAccountKnowsThePhonesItWasTold(t *testing.T) {
	h := newHarness(t)
	lids := &accountLIDs{LIDStore: h.client.Store.LIDs, db: h.deps.db, deviceID: h.id, log: h.log}
	lid, phone := types.NewJID("8001", types.HiddenUserServer), types.NewJID("5511977780001", types.DefaultUserServer)
	other := types.NewJID("8002", types.HiddenUserServer)
	// Another account's: only in whatsmeow's map.
	if err := lids.LIDStore.PutLIDMapping(t.Context(), other, types.NewJID("5511977780002", types.DefaultUserServer)); err != nil {
		t.Fatal(err)
	}
	for range 2 { // the second time, from memory
		if err := lids.PutManyLIDMappings(t.Context(), []store.LIDMapping{{LID: lid, PN: phone}}); err != nil {
			t.Fatal(err)
		}
	}
	for jid, want := range map[types.JID]string{lid: phone.User, other: ""} {
		chat, err := wa.CanonicalChat(t.Context(), lids, jid, types.EmptyJID)
		if err != nil || chat.Phone != want || chat.JID != jid.String() {
			t.Errorf("%s: %+v, %v", jid, chat, err)
		}
	}
	// whatsmeow itself still reads the whole map.
	if pn, err := lids.GetPNForLID(t.Context(), other); err != nil || pn.IsEmpty() {
		t.Errorf("whatsmeow lost a pair: %s, %v", pn, err)
	}
}
