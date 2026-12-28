import { Fragment } from "react";
import { chakra, Icon, IconButton } from "@chakra-ui/react";

import {
  MenuContent,
  MenuItem,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
} from "@/design-system/primitives/menu";
import {
  PopoverBody,
  PopoverContent,
  PopoverRoot,
  PopoverTrigger,
} from "@/design-system/primitives/popover";
import {
  FiCopy,
  FiCornerUpLeft,
  FiMoreHorizontal,
  FiSmile,
  FiTrash2,
} from "@/design-system/foundations/icons";
import { ReactionPicker } from "@/modules/conversations/components/ReactionPicker";
import { useMessageActionBar } from "@/modules/conversations/hooks/useMessageActionBar";
import type { MessageActionBarProps } from "@/modules/conversations/hooks/useMessageActionBar";
export type { MessageMenuItem } from "@/modules/conversations/hooks/useMessageActionBar";
export type { MessageActionBarProps } from "@/modules/conversations/hooks/useMessageActionBar";

const BAR_BUTTON = {
  variant: "quiet" as "ghost",
  size: "xs" as const,
  color: "text.muted",
  _hover: { bg: "bg.hover", color: "text.primary" },
};

/**
 * The actions of a message (`.mact`), beside its bubble: react, reply, and a
 * menu with the message's own actions (`menuItems`), reply, react, copy and
 * delete. It shows on hover and while the
 * focus is in it, always on a touch screen, and stays while one of its layers
 * is open. One stop of Tab (a toolbar): the arrows, Home and End move between
 * its buttons; Esc closes a layer and gives the focus back to its button.
 * Only the actions passed are offered.
 */
export function MessageActionBar(props: MessageActionBarProps) {
  const {
    reactions,
    myReaction,
    onReact,
    onReply,
    onCopy,
    deleteScopes,
    onDelete,
    fromMe,
    menuItems,
    t,
    isPickerOpen,
    setIsPickerOpen,
    isMenuOpen,
    setIsMenuOpen,
    bar,
    reactButton,
    moreButton,
    picker,
    pickerTimer,
    canReact,
    canDelete,
    stop,
    handleKeyDown,
    isOpen,
    buttons,
  } = useMessageActionBar(props);

  if (canReact) {
    buttons.push({
      key: "react",
      node: (index) => (
        <PopoverRoot
          open={isPickerOpen}
          onOpenChange={({ open }) => setIsPickerOpen(open)}
          positioning={{ placement: fromMe ? "top-end" : "top-start" }}
          // The focus lands on ours, or on the first: the picker's own stop.
          initialFocusEl={() =>
            picker.current?.querySelector<HTMLElement>('[tabindex="0"]') ?? null
          }
          finalFocusEl={() => reactButton.current}
          lazyMount
          unmountOnExit
        >
          <PopoverTrigger asChild>
            <IconButton
              ref={reactButton}
              aria-label={t("chat.actions.react")}
              data-cy="message-react"
              {...BAR_BUTTON}
              {...stop(index)}
            >
              <Icon boxSize="15px">
                <FiSmile />
              </Icon>
            </IconButton>
          </PopoverTrigger>
          <PopoverContent w="auto" borderRadius="full">
            <PopoverBody ref={picker} p="1">
              <ReactionPicker
                options={reactions}
                selected={myReaction}
                label={t("chat.actions.reactions")}
                onPick={(emoji) => {
                  setIsPickerOpen(false);
                  onReact?.(emoji);
                }}
              />
            </PopoverBody>
          </PopoverContent>
        </PopoverRoot>
      ),
    });
  }
  if (onReply) {
    buttons.push({
      key: "reply",
      node: (index) => (
        <IconButton
          aria-label={t("chat.actions.reply")}
          data-cy="message-reply"
          onClick={onReply}
          {...BAR_BUTTON}
          {...stop(index)}
        >
          <Icon boxSize="15px">
            <FiCornerUpLeft />
          </Icon>
        </IconButton>
      ),
    });
  }
  buttons.push({
    key: "more",
    node: (index) => (
      <MenuRoot
        open={isMenuOpen}
        onOpenChange={({ open }) => setIsMenuOpen(open)}
        positioning={{ placement: fromMe ? "top-end" : "top-start" }}
      >
        <MenuTrigger asChild>
          <IconButton
            ref={moreButton}
            aria-label={t("chat.actions.more")}
            data-cy="message-more"
            {...BAR_BUTTON}
            {...stop(index)}
          >
            <Icon boxSize="15px">
              <FiMoreHorizontal />
            </Icon>
          </IconButton>
        </MenuTrigger>
        <MenuContent minW="200px">
          {menuItems.map(
            ({ value, label, icon: Glyph, onSelect, disabled }) => (
              <MenuItem
                key={value}
                value={value}
                data-cy={`message-menu-${value}`}
                disabled={disabled}
                onClick={onSelect}
              >
                <Icon boxSize="15px">
                  <Glyph />
                </Icon>
                {label}
              </MenuItem>
            ),
          )}
          {menuItems.length > 0 &&
          (onReply || canReact || onCopy || canDelete) ? (
            <MenuSeparator />
          ) : null}
          {onReply ? (
            <MenuItem value="reply" onClick={onReply}>
              <Icon boxSize="15px">
                <FiCornerUpLeft />
              </Icon>
              {t("chat.actions.reply")}
            </MenuItem>
          ) : null}
          {canReact ? (
            <MenuItem
              value="react"
              // The picker opens at its own button once the menu is gone.
              onClick={() => {
                pickerTimer.current = setTimeout(
                  () => setIsPickerOpen(true),
                  0,
                );
              }}
            >
              <Icon boxSize="15px">
                <FiSmile />
              </Icon>
              {t("chat.actions.react")}
            </MenuItem>
          ) : null}
          {onCopy ? (
            <MenuItem value="copy" onClick={onCopy}>
              <Icon boxSize="15px">
                <FiCopy />
              </Icon>
              {t("chat.actions.copy")}
            </MenuItem>
          ) : null}
          {canDelete && (onReply || canReact || onCopy) ? (
            <MenuSeparator />
          ) : null}
          {canDelete
            ? deleteScopes.map((scope) => (
                <MenuItem
                  key={scope}
                  value={`delete-${scope}`}
                  data-cy={`message-delete-${scope}`}
                  onClick={() => onDelete?.(scope, moreButton.current)}
                  color="status.error.fg"
                  _highlighted={{
                    bg: "status.error.bg",
                    color: "status.error.fg",
                  }}
                >
                  <Icon boxSize="15px" color="status.error.fg">
                    <FiTrash2 />
                  </Icon>
                  {t(
                    scope === "everyone"
                      ? "chat.actions.deleteForEveryone"
                      : "chat.actions.deleteForMe",
                  )}
                </MenuItem>
              ))
            : null}
        </MenuContent>
      </MenuRoot>
    ),
  });

  return (
    <chakra.div
      ref={bar}
      role="toolbar"
      aria-label={t("chat.actions.label")}
      aria-orientation="horizontal"
      data-cy="message-actions"
      data-open={isOpen || undefined}
      display="flex"
      flexShrink={0}
      alignSelf="center"
      gap="1px"
      p="0.5"
      borderRadius="lg"
      bg="bg.elevated"
      boxShadow="sm"
      opacity={isOpen ? 1 : 0}
      transition="opacity 140ms ease"
      _groupHover={{ opacity: 1 }}
      _focusWithin={{ opacity: 1 }}
      css={{ "@media (hover: none)": { opacity: 1 } }}
      onKeyDown={handleKeyDown}
    >
      {buttons.map(({ key, node }, index) => (
        <Fragment key={key}>{node(index)}</Fragment>
      ))}
    </chakra.div>
  );
}
