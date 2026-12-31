package wa

import (
	"context"

	"go.mau.fi/whatsmeow/store"
	"go.mau.fi/whatsmeow/types"

	"kacto/connector/internal/db"
)

// accountPhones is a LIDStore that knows which phones the account was told: the
// map of whatsmeow is shared by every account.
type accountPhones interface {
	PhoneOfLID(ctx context.Context, lid types.JID) (types.JID, error)
}

// CanonicalChat gives a conversation one identity. WhatsApp addresses the same
// person by phone or by LID, depending on the message: the LID wins when known. The phone of a LID comes only from what the account was
// told.
func CanonicalChat(ctx context.Context, lids store.LIDStore, jid, alt types.JID) (db.Chat, error) {
	jid, alt = jid.ToNonAD(), alt.ToNonAD()
	if jid.Server == types.GroupServer {
		return db.Chat{JID: jid.String(), IsGroup: true}, nil
	}

	var lid, phone types.JID
	for _, candidate := range []types.JID{jid, alt} {
		switch candidate.Server {
		case types.HiddenUserServer:
			lid = candidate
		case types.DefaultUserServer:
			phone = candidate
		}
	}
	var err error
	if lid.IsEmpty() && !phone.IsEmpty() {
		lid, err = lids.GetLIDForPN(ctx, phone)
	} else if known, ok := lids.(accountPhones); ok && phone.IsEmpty() && !lid.IsEmpty() {
		phone, err = known.PhoneOfLID(ctx, lid)
	}
	if err != nil {
		return db.Chat{}, err
	}

	chat := db.Chat{JID: jid.String(), Phone: phone.User}
	if !lid.IsEmpty() {
		chat.JID = lid.ToNonAD().String()
	}
	return chat, nil
}

// IsConversation excludes status updates, newsletters, broadcasts and bots.
func IsConversation(jid types.JID) bool {
	switch jid.Server {
	case types.DefaultUserServer, types.HiddenUserServer, types.GroupServer:
		return true
	}
	return false
}
