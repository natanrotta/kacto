import { InfoRow } from "@/design-system/data/InfoRow";
import { FieldError } from "@/design-system/forms/FieldError";
import { Box, Flex, SimpleGrid, Stack } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type {
  Contact,
  TagWithCount,
} from "@/modules/contacts/domain/entities/Contact";
import { ContactAvatarPicker } from "@/modules/contacts/components/ContactAvatarPicker";
import { PhoneInput } from "@/design-system/forms/PhoneInput";
import { TagSelect } from "@/modules/contacts/components/tags/TagSelect";
import type { ContactFormState } from "@/modules/contacts/hooks/useContactForm";
import type { ContactField } from "@/modules/contacts/utils/contactForm";
import { FormField } from "@/design-system/forms/FormField";
import { FiMail } from "@/design-system/foundations/icons";
import { formatDateTime } from "@/shared/utils/date/date";

interface ContactFormFieldsProps {
  form: ContactFormState;
  /** The saved contact: its facts go on the line under the fields. */
  contact: Contact | null;
  tags: TagWithCount[];
  autoFocus?: boolean;
  stacked?: boolean;
}

/** The fields of a contact (name; phone and e-mail side by side; tags) and,
 *  for a saved one, where it came from and when. */
export function ContactFormFields({
  form,
  contact,
  tags,
  autoFocus = false,
  stacked = false,
}: ContactFormFieldsProps) {
  const { t } = useTranslation("contacts");
  const {
    formData,
    errors,
    formError,
    change,
    changePhone,
    changeTags,
    changeAvatar,
  } = form;
  const errorText = (field: ContactField) =>
    errors[field] ? t(errors[field]) : undefined;

  const nameField = (
    <FormField
      label={t("form.name")}
      placeholder={t("form.namePlaceholder")}
      required
      value={formData.name}
      onChange={(value) => change("name", value)}
      error={errorText("name")}
      autoComplete="off"
      maxLength={120}
      autoFocus={autoFocus}
    />
  );

  return (
    <Stack gap="4">
      {formError ? <FieldError fontSize="sm">{t(formError)}</FieldError> : null}
      {contact ? (
        <Flex gap="4" align="flex-start">
          <ContactAvatarPicker
            name={formData.name || contact.name}
            src={
              formData.avatarRef === contact.avatarRef
                ? contact.avatarUrl
                : undefined
            }
            avatarRef={formData.avatarRef}
            onChange={changeAvatar}
          />
          <Box flex="1" minW={0}>
            {nameField}
          </Box>
        </Flex>
      ) : (
        nameField
      )}
      <SimpleGrid columns={stacked ? 1 : { base: 1, md: 2 }} gap="4">
        <PhoneInput
          label={t("form.phone")}
          country={formData.country}
          number={formData.phone}
          onChange={changePhone}
          error={errorText("phone")}
        />
        <FormField
          label={t("form.email")}
          placeholder={t("form.emailPlaceholder")}
          type="email"
          inputMode="email"
          value={formData.email}
          onChange={(value) => change("email", value)}
          error={errorText("email")}
          autoComplete="off"
          maxLength={254}
          startElement={<FiMail aria-hidden />}
        />
      </SimpleGrid>
      <TagSelect tags={tags} value={formData.tagIds} onChange={changeTags} />
      {contact ? (
        <Flex
          data-cy="contact-details"
          columnGap="4"
          rowGap="1"
          wrap="wrap"
          pt="3"
          borderTopWidth="1px"
          borderColor="border.subtle"
          fontSize="xs"
          color="text.muted"
        >
          {contact.instagramUsername ? (
            <InfoRow
              inline
              label={t("form.instagram")}
              value={`@${contact.instagramUsername}`}
            />
          ) : null}
          <InfoRow
            inline
            label={t("form.source")}
            value={t(`source.${contact.source}`, {
              defaultValue: contact.source,
            })}
          />
          <InfoRow
            inline
            label={t("form.createdAt")}
            value={formatDateTime(contact.createdAt)}
          />
          <InfoRow
            inline
            label={t("form.updatedAt")}
            value={formatDateTime(contact.updatedAt)}
          />
        </Flex>
      ) : null}
    </Stack>
  );
}
