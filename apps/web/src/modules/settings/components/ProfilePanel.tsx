import { SaveButton } from "@/design-system/actions/SaveButton";
import { LoadingIndicator } from "@/design-system/feedback/LoadingIndicator";

import { Box, Button, chakra, Flex, Icon, Stack, Text } from "@chakra-ui/react";

import { FormField } from "@/design-system/forms/FormField";
import { FiEdit2, FiLock } from "@/design-system/foundations/icons";
import { CopyField } from "@/design-system/forms/CopyField";
import { Panel } from "@/design-system/layout/Panel";
import { UserAvatarGalleryModal } from "@/modules/settings/components/UserAvatarGalleryModal";

import { ProfileAvatar } from "@/modules/settings/components/ProfileAvatar";
import { SettingsSection } from "@/modules/settings/components/SettingsSection";

import { useProfilePanelController } from "@/modules/settings/hooks/useProfilePanelController";
import type { ProfilePanelProps } from "@/modules/settings/hooks/useProfilePanelController";

const FORM_ID = "profile-name";

/**
 * Perfil: who the user is on the panel. The illustration (picked in a
 * gallery and saved at once), the name (saved with its button, only while it
 * differs from the saved one and is not empty), the e-mail, read-only, and
 * the password, changed through a link sent by e-mail (none with Google).
 */
export function ProfilePanel(props: ProfilePanelProps) {
  const {
    user,
    t,
    save,
    saveAvatar,
    link,
    isGalleryOpen,
    setGalleryOpen,
    isAvatarBusy,
    editAvatar,
    setDraft,
    value,
    isEmpty,
    canSave,
    handleSubmit,
  } = useProfilePanelController(props);

  return (
    <Stack gap="4">
      <Panel overflow="hidden" data-cy="profile-hero">
        {/* A tinted band with a faint grid, under the avatar's top half. */}
        <Box
          aria-hidden
          h="80px"
          bgColor="bg.subtle"
          bgImage="linear-gradient(115deg, {colors.bg.brand.subtle} 0%, transparent 70%), linear-gradient({colors.border.subtle} 1px, transparent 1px), linear-gradient(90deg, {colors.border.subtle} 1px, transparent 1px)"
          bgSize="auto, 28px 28px, 28px 28px"
          borderBottomWidth="1px"
          borderColor="border.subtle"
        />
        <Flex
          align={{ base: "flex-start", md: "flex-end" }}
          direction={{ base: "column", md: "row" }}
          gap={{ base: 3, md: 5 }}
          px={{ base: 3, md: 5 }}
          pb="4"
          mt="-58px"
        >
          <ProfileAvatar
            user={user}
            onClick={editAvatar}
            label={t("profile.avatar.choose")}
            busy={isAvatarBusy}
          />
          <Flex direction="column" flex="1" minW={0} pb={{ md: 2 }}>
            <Text
              fontSize="xl"
              fontWeight="semibold"
              color="text.primary"
              truncate
            >
              {user.name}
            </Text>
            <Text fontSize="sm" color="text.muted" truncate>
              {user.email}
            </Text>
          </Flex>
          {/* `aria-disabled`, not `disabled`: a disabled button drops the
              focus while the pick saves. */}
          <Button
            variant="outline"
            size="sm"
            mb={{ md: 2 }}
            aria-haspopup="dialog"
            aria-busy={isAvatarBusy}
            aria-disabled={isAvatarBusy || undefined}
            cursor={isAvatarBusy ? "progress" : undefined}
            onClick={editAvatar}
            data-cy="profile-avatar-change"
          >
            {isAvatarBusy ? (
              <LoadingIndicator size="xs" />
            ) : (
              <Icon boxSize="3.5" aria-hidden>
                <FiEdit2 />
              </Icon>
            )}
            {t("profile.avatar.change")}
          </Button>
        </Flex>
      </Panel>
      <Panel>
        <SettingsSection
          title={t("profile.name")}
          description={t("profile.nameDescription")}
        >
          <chakra.form
            id={FORM_ID}
            onSubmit={handleSubmit}
            noValidate
            display="flex"
            alignItems="flex-start"
            gap="2"
          >
            <Box flex="1" minW={0}>
              <FormField
                aria-label={t("profile.name")}
                value={value}
                onChange={setDraft}
                error={isEmpty ? t("profile.nameRequired") : undefined}
                autoComplete="name"
                data-cy="profile-name"
              />
            </Box>
            <SaveButton
              type="submit"
              isDirty={canSave}
              isSaving={save.isPending}
              data-cy="profile-save"
            />
          </chakra.form>
        </SettingsSection>
        <SettingsSection
          title={t("profile.email")}
          description={t("profile.emailHelper")}
        >
          <CopyField
            value={user.email}
            copyLabel={t("profile.copyEmail")}
            isMono={false}
          />
        </SettingsSection>
        <SettingsSection
          title={t("security.password")}
          description={
            user.hasPassword
              ? t("security.passwordDescription")
              : t("security.googleOnly")
          }
          isLast
        >
          {user.hasPassword ? (
            <Button
              variant="outline"
              loading={link.isPending}
              onClick={() => link.mutate(user.email)}
              data-cy="settings-change-password"
            >
              <Icon boxSize="3.5" aria-hidden>
                <FiLock />
              </Icon>
              {t("security.changePassword")}
            </Button>
          ) : null}
        </SettingsSection>
      </Panel>
      <UserAvatarGalleryModal
        isOpen={isGalleryOpen}
        onClose={() => setGalleryOpen(false)}
        selectedRef={user.avatarRef}
        onSelect={saveAvatar.mutate}
      />
    </Stack>
  );
}
