package main

import (
	"errors"
	"log/slog"
	"strings"
	"testing"
)

func TestLogHidesDriverMessages(t *testing.T) {
	attr := safeAttribute(nil, slog.Any("error", errors.New("private")))
	if attr.Key != "errorType" || strings.Contains(attr.String(), "private") {
		t.Fatal("leaked error")
	}
}
