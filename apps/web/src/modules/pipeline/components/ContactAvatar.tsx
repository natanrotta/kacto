import { memo } from "react";
import { Box, chakra } from "@chakra-ui/react";
import { Avatar } from "@/design-system/primitives/avatar";
import { tagColorToken, tagTint } from "@/modules/contacts";
import { avatarColorOf } from "@/modules/pipeline/utils/dealCard";
import { avatarIllustrationUrl } from "@/shared/utils/format/avatarIllustration";

const BOX = { xs: "5", sm: "8", md: "9", lg: "11" } as const;

/** A contact on the board: its illustration in a rounded square, or, without
 *  one, its initials tinted by its name, with an edge of the same tint. */
export const ContactAvatar = memo(function ContactAvatar({
  name,
  avatarRef,
  size = "md",
}: {
  name: string;
  /** The contact's illustration (`AvatarRef`). */
  avatarRef?: string | null;
  size?: keyof typeof BOX;
}) {
  const illustration = avatarIllustrationUrl(avatarRef);
  if (illustration) {
    return (
      <Box
        aria-hidden="true"
        boxSize={BOX[size]}
        flexShrink={0}
        borderRadius={size === "lg" ? "xl" : size === "xs" ? "sm" : "lg"}
        borderWidth="1px"
        borderColor="border.subtle"
        bg="bg.hover"
        display="grid"
        placeItems="center"
        overflow="hidden"
        data-cy="contact-avatar-illustration"
      >
        <chakra.img src={illustration} alt="" boxSize="78%" draggable={false} />
      </Box>
    );
  }
  const color = avatarColorOf(name);
  return (
    <Avatar
      aria-hidden="true"
      name={name}
      shape="rounded"
      boxSize={BOX[size]}
      flexShrink={0}
      borderRadius={size === "lg" ? "xl" : size === "xs" ? "sm" : "lg"}
      borderWidth="1px"
      borderColor={`color-mix(in srgb, {colors.${tagColorToken(color)}} 28%, transparent)`}
      fontSize={size === "lg" ? "sm" : size === "xs" ? "2xs" : "xs"}
      fontWeight="600"
      bg={tagTint(color)}
      color={tagColorToken(color)}
    />
  );
});
