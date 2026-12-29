import { memo, useState, type ReactNode } from "react";
import { Box, chakra, Icon } from "@chakra-ui/react";
import type { DeviceType } from "@kacto/shared-types";
import { Avatar } from "@/design-system/primitives/avatar";
import { FiUser, FiUsers } from "@/design-system/foundations/icons";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import {
  avatarIllustrationUrl,
  groupAvatarRefs,
} from "@/shared/utils/format/avatarIllustration";

const SIZES = {
  /** The header of a conversation. */
  sm: { box: "28px", fontSize: "2xs", glyph: 3.5, badge: 3 },
  /** A line of the list. */
  md: { box: "9", fontSize: "xs", glyph: 4, badge: 3.5 },
  /** The top of the details drawer. */
  lg: { box: "52px", fontSize: "md", glyph: 5, badge: 4.5 },
} as const;

interface ChatAvatarProps {
  /** The contact's or the group's name: its initials, when there is no
   *  photo. */
  name: string | null;
  /** The photo, when the channel gave one. */
  src?: string | null;
  /** The contact's illustration (`AvatarRef`), shown when there is no
   *  photo. */
  avatarRef?: string | null;
  isGroup?: boolean;
  /** A group without a photo is a stack of three illustrations picked from
   *  this (its id): the same ones every time. Without it, a glyph. */
  groupSeed?: string;
  size?: keyof typeof SIZES;
  /** A small seal of the channel at the corner. */
  channel?: DeviceType;
  /** What the seal says ("WhatsApp · Vendas"); the channel's name by default. */
  channelLabel?: string;
}

/** One illustration in a circle of the surface. */
function Illustration({ url, size }: { url: string; size: string }) {
  return (
    <Box
      boxSize={size}
      borderRadius="full"
      bg="bg.hover"
      display="grid"
      placeItems="center"
      overflow="hidden"
    >
      <chakra.img
        src={url}
        alt=""
        boxSize="82%"
        draggable={false}
        data-cy="chat-avatar-illustration"
      />
    </Box>
  );
}

/** Three illustrations leaning on each other: a group of people. */
function GroupStack({ seed, size }: { seed: string; size: string }) {
  const [back, left, right] = groupAvatarRefs(seed).map(avatarIllustrationUrl);
  const tile = (url: string | null, position: Record<string, string>) =>
    url ? (
      <chakra.img
        src={url}
        alt=""
        position="absolute"
        boxSize="60%"
        borderRadius="full"
        bg="bg.surface"
        // A ring of the surface detaches each one from the one behind.
        boxShadow="0 0 0 1.5px {colors.bg.surface}"
        draggable={false}
        data-cy="chat-avatar-illustration"
        {...position}
      />
    ) : null;
  return (
    <Box
      position="relative"
      boxSize={size}
      borderRadius="full"
      bg="bg.hover"
      data-cy="chat-avatar-group"
    >
      {tile(back, { top: "4%", left: "20%" })}
      {tile(left, { bottom: "4%", left: "2%" })}
      {tile(right, { bottom: "4%", right: "2%" })}
    </Box>
  );
}

/** A native lazy image needs a visible box to start loading. Keep the
 * contact's illustration underneath until the channel photo is ready. */
function ChannelPhoto({
  src,
  size,
  children,
}: {
  src: string;
  size: string;
  children: ReactNode;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <Box
      position="relative"
      boxSize={size}
      borderRadius="full"
      overflow="hidden"
      bg="bg.hover"
    >
      {!loaded && children}
      <chakra.img
        src={src}
        alt=""
        draggable={false}
        loading="lazy"
        referrerPolicy="no-referrer"
        position="absolute"
        inset="0"
        boxSize="full"
        objectFit="cover"
        opacity={loaded ? 1 : 0}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(false)}
        data-cy="chat-avatar-photo"
      />
    </Box>
  );
}

/**
 * Who a conversation is with (`.av`): the photo when there is one; without
 * it the contact's illustration, or the initials; a stack of three
 * illustrations for a group; and the channel's seal. The picture is
 * decorative: the name is always written next to it.
 */
export const ChatAvatar = memo(function ChatAvatar({
  name,
  src,
  avatarRef,
  isGroup = false,
  groupSeed,
  size = "md",
  channel,
  channelLabel,
}: ChatAvatarProps) {
  const look = SIZES[size];
  const initials = (
    <Avatar
      aria-hidden="true"
      boxSize={look.box}
      bg="bg.hover"
      color="text.secondary"
      fontSize={look.fontSize}
      fontWeight="600"
      name={isGroup ? undefined : (name ?? undefined)}
      icon={
        isGroup || !name ? (
          <Icon boxSize={look.glyph}>{isGroup ? <FiUsers /> : <FiUser />}</Icon>
        ) : undefined
      }
    />
  );
  const illustration = isGroup ? null : avatarIllustrationUrl(avatarRef);
  const fallback =
    isGroup && groupSeed ? (
      <GroupStack seed={groupSeed} size={look.box} />
    ) : illustration ? (
      <Illustration url={illustration} size={look.box} />
    ) : (
      initials
    );
  return (
    <Box position="relative" flexShrink={0} data-cy="chat-avatar">
      {src ? (
        <ChannelPhoto key={src} src={src} size={look.box}>
          {fallback}
        </ChannelPhoto>
      ) : (
        fallback
      )}
      {channel ? (
        <Box
          position="absolute"
          right="-2px"
          bottom="-2px"
          display="grid"
          placeItems="center"
          borderRadius="25%"
          // A ring of the surface detaches the tile from the photo.
          boxShadow="0 0 0 2px {colors.bg.surface}"
        >
          <DeviceTypeIcon
            type={channel}
            boxSize={look.badge}
            label={channelLabel}
          />
        </Box>
      ) : null}
    </Box>
  );
});
