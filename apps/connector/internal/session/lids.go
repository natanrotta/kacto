package session

import (
	"context"
	"log/slog"
	"sync"

	"go.mau.fi/whatsmeow/store"
	"go.mau.fi/whatsmeow/types"

	"kacto/connector/internal/db"
)

// accountLIDs is whatsmeow's map of LIDs and phones, plus what of it the account
// may know. The map is of every account of the server, and whatsmeow needs it
// whole to encrypt; what Kacto CRM shows comes only from what WhatsApp told
// this account (`wa.CanonicalChat` reads PhoneOfLID).
type accountLIDs struct {
	store.LIDStore
	db       *db.DB
	deviceID string
	log      *slog.Logger
	seen     sync.Map // LID → phone, already saved by this client
}

func (a *accountLIDs) PutLIDMapping(ctx context.Context, lid, pn types.JID) error {
	a.record(ctx, []store.LIDMapping{{LID: lid, PN: pn}})
	return a.LIDStore.PutLIDMapping(ctx, lid, pn)
}

func (a *accountLIDs) PutManyLIDMappings(ctx context.Context, mappings []store.LIDMapping) error {
	a.record(ctx, mappings)
	return a.LIDStore.PutManyLIDMappings(ctx, mappings)
}

// PhoneOfLID is empty when WhatsApp never told it to this account.
func (a *accountLIDs) PhoneOfLID(ctx context.Context, lid types.JID) (types.JID, error) {
	phone, err := a.db.PhoneOfLID(ctx, a.deviceID, lid.User)
	if err != nil || phone == "" {
		return types.EmptyJID, err
	}
	return types.NewJID(phone, types.DefaultUserServer), nil
}

// record never fails the caller: a pair that is not saved is told again.
func (a *accountLIDs) record(ctx context.Context, mappings []store.LIDMapping) {
	var fresh []db.LIDPhone
	for _, m := range mappings {
		if m.LID.Server != types.HiddenUserServer || m.PN.Server != types.DefaultUserServer {
			continue
		}
		if known, ok := a.seen.Load(m.LID.User); ok && known == m.PN.User {
			continue
		}
		fresh = append(fresh, db.LIDPhone{LID: m.LID.User, Phone: m.PN.User})
	}
	if len(fresh) == 0 {
		return
	}
	if err := a.db.SaveLIDPhones(ctx, a.deviceID, fresh); err != nil {
		a.log.Warn("could not save the phones WhatsApp told", "error", err)
		return
	}
	for _, p := range fresh {
		a.seen.Store(p.LID, p.Phone)
	}
}
