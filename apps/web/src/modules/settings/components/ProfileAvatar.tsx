import { chakra, Icon } from "@chakra-ui/react";
import type { AuthUser } from "@/modules/auth";
import { FiEdit2 } from "@/design-system/foundations/icons";
import { UserAvatar } from "@/design-system/media/UserAvatar";

interface ProfileAvatarProps {
  user: AuthUser;
  label: string;
  busy: boolean;
  onClick: () => void;
}

export function ProfileAvatar({
  user,
  label,
  busy,
  onClick,
}: ProfileAvatarProps) {
  return (
    <chakra.button
      type="button"
      data-cy="profile-avatar-edit"
      aria-label={label}
      aria-haspopup="dialog"
      aria-disabled={busy || undefined}
      aria-busy={busy}
      cursor={busy ? "progress" : "pointer"}
      _focusVisible={{
        outline: "2px solid",
        outlineColor: "border.focus",
        outlineOffset: "3px",
      }}
      onClick={onClick}
      position="relative"
      display="inline-flex"
      flexShrink={0}
      borderRadius="full"
      bg="bg.surface"
      p="1.5"
      boxShadow="md"
    >
      <UserAvatar avatarRef={user.avatarRef} size={104} />
      <chakra.span
        aria-hidden
        position="absolute"
        right="1"
        bottom="1"
        boxSize="26px"
        display="grid"
        placeItems="center"
        borderRadius="full"
        bg="bg.brand.solid"
        color="text.onBrand"
        boxShadow="0 0 0 2px {colors.bg.surface}"
      >
        <Icon boxSize="3">
          <FiEdit2 />
        </Icon>
      </chakra.span>
    </chakra.button>
  );
}
