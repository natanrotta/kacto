import { Box, Flex, Grid, Separator, Stack, Text } from "@chakra-ui/react";

import { EMAIL_FORMATS, EMAIL_TEMPLATE_LIMITS } from "@kacto/shared-types";
import { FieldError } from "@/design-system/forms/FieldError";
import { FormField } from "@/design-system/forms/FormField";
import { TextAreaField } from "@/design-system/forms/TextAreaField";

import { FiSend, FiTrash2 } from "@/design-system/foundations/icons";
import { ActionMenu } from "@/design-system/actions/ActionMenu";
import { AppModal } from "@/design-system/overlays/AppModal";
import { CodeView } from "@/modules/email-marketing/components/CodeView";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";

import type { EmailFormat } from "@/modules/email-marketing/domain/entities/EmailMarketing";

import { EmailTemplatePreview } from "@/modules/email-marketing/components/EmailTemplatePreview";
import { EmailTemplateToolbar } from "@/modules/email-marketing/components/EmailTemplateToolbar";
import { EmailVariableMenu } from "@/modules/email-marketing/components/EmailVariableMenu";

import { formatHtml } from "@/modules/email-marketing/utils/htmlFormat";

import { useEmailTemplateEditorController } from "@/modules/email-marketing/hooks/useEmailTemplateEditorController";
import type { EmailTemplateEditorProps } from "@/modules/email-marketing/hooks/useEmailTemplateEditorController";

/**
 * The template editor, in a modal: the name and the subject on the left, the
 * e-mail on the right as it is sent (computer or phone) or its body: raw text,
 * or HTML in a code editor, formatted to be read (typed, pasted or uploaded;
 * "Formatar" lays it out again). A new template chooses which; a saved one
 * keeps it. The contact's data goes in as `{{contato.nome}}`, and the preview
 * shows it with a contact's own. "Enviar teste" saves first when there is
 * something to save, then sends the template to the user's own e-mail.
 * Rendered only while open, with a key per template, so it starts from it.
 */
export function EmailTemplateEditor(props: EmailTemplateEditorProps) {
  const {
    onClose,
    t,
    i18n,
    remove,
    sendTest,
    template,
    draft,
    errors,
    view,
    setView,
    device,
    setDevice,
    isConfirmingDelete,
    setIsConfirmingDelete,
    previewContact,
    setPreviewContact,
    codeRef,
    subjectRef,
    textRef,
    isText,
    body,
    isDirty,
    isSaving,
    isBusy,
    change,
    insertInSubject,
    insertInBody,
    chooseFormat,
    handleUpload,
    handleSave,
    handleSendTest,
    handleDelete,
    message,
  } = useEmailTemplateEditorController(props);

  return (
    <AppModal
      isOpen
      onClose={onClose}
      title={template ? template.name : t("editor.newTitle")}
      maxW="1120px"
      height="min(760px, calc(100dvh - 4rem))"
      isBodyFlush
      primaryActionLabel={t("common:actions.save")}
      onPrimaryAction={handleSave}
      isPrimaryLoading={isSaving && !sendTest.isPending}
      isPrimaryDisabled={!isDirty || isBusy}
      isLocked={isBusy}
      headerActions={
        <>
          <ActionMenu
            triggerLabel={t("editor.moreActions")}
            items={[
              {
                label: t("editor.sendTest"),
                icon: FiSend,
                onClick: handleSendTest,
                isDisabled: isBusy,
              },
              ...(template
                ? [
                    {
                      label: t("editor.delete"),
                      icon: FiTrash2,
                      onClick: () => setIsConfirmingDelete(true),
                      isDisabled: isBusy,
                      isDanger: true,
                    },
                  ]
                : []),
            ]}
          />
          <Separator orientation="vertical" h="5" ms="1" />
        </>
      }
    >
      <Grid
        templateColumns={{ base: "minmax(0, 1fr)", lg: "280px minmax(0, 1fr)" }}
        h={{ base: "auto", lg: "full" }}
        minH="0"
        data-cy="email-template-editor"
      >
        <Stack
          gap="3.5"
          px="4"
          py="4"
          borderRightWidth={{ lg: "1px" }}
          borderBottomWidth={{ base: "1px", lg: "0" }}
          borderColor="border.subtle"
        >
          <Text textStyle="overline" color="text.muted">
            {t("editor.config")}
          </Text>
          <FormField
            label={t("editor.name")}
            value={draft.name}
            onChange={change("name")}
            error={message("name")}
            maxLength={EMAIL_TEMPLATE_LIMITS.name}
            data-cy="email-template-name"
          />
          <Stack gap="1" align="flex-start">
            <TextAreaField
              ref={subjectRef}
              rows={2}
              autoresize
              maxH="150px"
              resize="none"
              fontSize="md"
              lineHeight="1.45"
              label={t("editor.subject")}
              value={draft.subject}
              onChange={(value) =>
                change("subject")(value.replace(/[\r\n]+/g, " "))
              }
              error={message("subject")}
              maxLength={EMAIL_TEMPLATE_LIMITS.subject}
              data-cy="email-template-subject"
            />
            <EmailVariableMenu
              label={t("variables.insertSubject")}
              onInsert={insertInSubject}
              dataCy="email-variable-subject"
            />
          </Stack>
          <Stack gap="1.5" align="flex-start">
            <Text fontSize="xs" color="text.secondary" fontWeight="500">
              {t("editor.formatLabel")}
            </Text>
            {template ? (
              <Text fontSize="sm" data-cy="email-template-format-saved">
                {t(`editor.formats.${draft.format}`)}
              </Text>
            ) : (
              <SegmentedControl<EmailFormat>
                ariaLabel={t("editor.formatLabel")}
                value={draft.format}
                onChange={chooseFormat}
                isFitted
                options={EMAIL_FORMATS.map((format) => ({
                  value: format,
                  label: t(`editor.formats.${format}`),
                }))}
              />
            )}
            <Text fontSize="xs" color="text.muted">
              {t(`editor.formatHelp.${draft.format}`)}
              {template ? null : ` ${t("editor.formatFixed")}`}
            </Text>
          </Stack>
          <Text fontSize="xs" color="text.muted">
            {t("editor.footerNote")}
          </Text>
        </Stack>

        <Flex
          direction="column"
          minH={{ base: "420px", lg: "0" }}
          bg="bg.sunken"
        >
          <EmailTemplateToolbar
            format={draft.format}
            view={view}
            onViewChange={setView}
            device={device}
            onDeviceChange={setDevice}
            canFormat={Boolean(draft.html.trim())}
            onFormat={() => change("html")(formatHtml(draft.html))}
            onInsert={insertInBody}
            onUpload={handleUpload}
          />
          <Box flex="1" minH="0" overflowY="auto" px="4" py="4">
            {view === "preview" ? (
              <EmailTemplatePreview
                subject={draft.subject}
                body={body}
                device={device}
                contact={previewContact}
                onContactChange={setPreviewContact}
              />
            ) : isText ? (
              <Stack gap="2" h="full" minH="320px">
                <TextAreaField
                  isFill
                  ref={textRef}
                  value={draft.text}
                  onChange={change("text")}
                  aria-label={t("editor.textBody")}
                  aria-invalid={Boolean(errors.text)}
                  aria-describedby="email-template-text-note"
                  placeholder={t("editor.textPlaceholder")}
                  minH="320px"
                  bg="bg.surface"
                  lineHeight="1.6"
                  data-cy="email-template-text"
                />
                <Flex
                  justify="space-between"
                  gap="3"
                  id="email-template-text-note"
                >
                  {errors.text ? (
                    <FieldError fontSize="xs">{message("text")}</FieldError>
                  ) : (
                    <Text fontSize="xs" color="text.muted">
                      {t("editor.textHelper")}
                    </Text>
                  )}
                  <Text
                    fontSize="xs"
                    color="text.muted"
                    flexShrink={0}
                    fontVariantNumeric="tabular-nums"
                  >
                    {t("editor.textCount", {
                      used: draft.text.length.toLocaleString(i18n.language),
                      max: EMAIL_TEMPLATE_LIMITS.text.toLocaleString(
                        i18n.language,
                      ),
                    })}
                  </Text>
                </Flex>
              </Stack>
            ) : (
              <Stack gap="2" h="full" minH="320px">
                <CodeView
                  ref={codeRef}
                  value={draft.html}
                  onChange={change("html")}
                  ariaLabel={t("editor.htmlCode")}
                  isInvalid={Boolean(errors.html)}
                  describedBy="email-template-html-note"
                  dataCy="email-template-html"
                  minH="0"
                />
                <Text
                  id="email-template-html-note"
                  fontSize="xs"
                  color={errors.html ? "status.error.fg" : "text.muted"}
                  role={errors.html ? "alert" : undefined}
                >
                  {message("html") ?? t("editor.htmlHelper")}
                </Text>
              </Stack>
            )}
          </Box>
        </Flex>
      </Grid>

      <ConfirmDialog
        isOpen={isConfirmingDelete}
        onClose={() => setIsConfirmingDelete(false)}
        onConfirm={handleDelete}
        title={t("editor.deleteTitle")}
        description={t("editor.deleteDescription", {
          name: template?.name ?? "",
        })}
        confirmLabel={t("editor.delete")}
        isLoading={remove.isPending}
        isDanger
      />
    </AppModal>
  );
}
