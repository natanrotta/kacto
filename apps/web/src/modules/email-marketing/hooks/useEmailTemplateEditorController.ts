import { useMemo, useRef, useState } from "react";

import { useTranslation } from "react-i18next";
import { EMAIL_TEMPLATE_LIMITS } from "@kacto/shared-types";

import type { Contact } from "@/modules/contacts";

import { type CodeViewHandle } from "@/modules/email-marketing/components/CodeView";

import { useNotify } from "@/shared/hooks/useNotify";
import type {
  EmailFormat,
  EmailTemplate,
} from "@/modules/email-marketing/domain/entities/EmailMarketing";
import type { PreviewDevice } from "@/modules/email-marketing/components/EmailPreview";

import { type EditorView } from "@/modules/email-marketing/components/EmailTemplateToolbar";

import {
  useCreateEmailTemplateMutation,
  useDeleteEmailTemplateMutation,
  useSendTestEmailMutation,
  useUpdateEmailTemplateMutation,
} from "@/modules/email-marketing/application/mutations/useEmailTemplatesMutations";
import {
  differsBeyondSpacing,
  formatHtml,
} from "@/modules/email-marketing/utils/htmlFormat";
import {
  checkHtmlUpload,
  readHtmlFile,
} from "@/modules/email-marketing/utils/htmlUpload";
import { insertAtCursor } from "@/modules/email-marketing/utils/insertAtCursor";
import {
  bodyFieldOf,
  bodyOf,
  changedInput,
  draftOf,
  EMPTY_TEMPLATE,
  isSameDraft,
  templateFailure,
  templateInput,
  validateTemplate,
  type TemplateDraft,
  type TemplateErrors,
  type TemplateField,
} from "@/modules/email-marketing/utils/templateForm";

export interface EmailTemplateEditorProps {
  /** `null` for a new template. */
  template: EmailTemplate | null;
  onClose: () => void;
}
export function useEmailTemplateEditorController({
  template: initial,
  onClose,
}: EmailTemplateEditorProps) {
  const { t, i18n } = useTranslation("emailMarketing");
  const { showSuccess, showError, showWarning } = useNotify();
  const create = useCreateEmailTemplateMutation();
  const update = useUpdateEmailTemplateMutation();
  const remove = useDeleteEmailTemplateMutation();
  const sendTest = useSendTestEmailMutation();

  // A new template, once saved, is edited as itself.
  const [template, setTemplate] = useState<EmailTemplate | null>(initial);
  const saved = useMemo(
    () => (template ? draftOf(template) : EMPTY_TEMPLATE),
    [template],
  );
  const [draft, setDraft] = useState<TemplateDraft>(saved);
  const [errors, setErrors] = useState<TemplateErrors>({});
  const [view, setView] = useState<EditorView>(initial ? "preview" : "body");
  const [device, setDevice] = useState<PreviewDevice>("desktop");
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [previewContact, setPreviewContact] = useState<Contact | null>(null);
  const codeRef = useRef<CodeViewHandle>(null);
  const subjectRef = useRef<HTMLTextAreaElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const isText = draft.format === "TEXT";
  const bodyField = bodyFieldOf(draft);
  const body = useMemo(() => bodyOf(draft), [draft]);

  const isDirty = !template || !isSameDraft(draft, saved);
  const isSaving = create.isPending || update.isPending;
  const isBusy = isSaving || sendTest.isPending || remove.isPending;

  const change = (field: TemplateField) => (value: string) => {
    setDraft((state) => ({ ...state, [field]: value }));
    setErrors((state) => ({ ...state, [field]: undefined }));
  };

  /** Where the cursor was in the subject, in place of what was selected. */
  const insertInSubject = (token: string) => {
    const subject = insertAtCursor(subjectRef.current, draft.subject, token);
    if (subject.length <= EMAIL_TEMPLATE_LIMITS.subject)
      change("subject")(subject);
  };

  const insertInBody = (token: string) => {
    if (isText)
      change("text")(insertAtCursor(textRef.current, draft.text, token));
    else codeRef.current?.insert(token);
  };

  /** Only of a new template: what was written in the other one stays there. */
  const chooseFormat = (format: EmailFormat) => {
    setDraft((state) => ({ ...state, format }));
    setView("body");
  };

  const handleUpload = async (file: File) => {
    const check = checkHtmlUpload(file);
    if (!check.ok) {
      setErrors((state) => ({
        ...state,
        html: {
          key:
            check.error === "size"
              ? "editor.errors.htmlTooBig"
              : "editor.errors.htmlType",
        },
      }));
      setView("body");
      return;
    }
    try {
      change("html")(formatHtml(await readHtmlFile(file)));
    } catch {
      setErrors((state) => ({
        ...state,
        html: { key: "editor.errors.htmlRead" },
      }));
    }
    setView("body");
  };

  /** Saves when there is something to save; the saved template, or `null`
   *  when the draft is not valid or the API refused it. */
  const save = async (): Promise<EmailTemplate | null> => {
    if (template && !isDirty) return template;
    const invalid = validateTemplate(draft, saved);
    if (Object.keys(invalid).length > 0) {
      setErrors(invalid);
      if (invalid[bodyField]) setView("body");
      return null;
    }
    const input = templateInput(draft);
    try {
      const result = template
        ? await update.mutateAsync({
            id: template.id,
            input: changedInput(draft, saved),
          })
        : await create.mutateAsync(input);
      // The editor and the preview show what was saved: of HTML, the sanitized
      // one, which is what will be sent.
      setTemplate(result);
      setDraft(draftOf(result));
      if (
        result.html !== null &&
        input.html !== undefined &&
        differsBeyondSpacing(result.html, input.html)
      ) {
        showWarning(t("editor.sanitized"));
      }
      return result;
    } catch (error) {
      const refusal = templateFailure(error);
      if (refusal) {
        setErrors((state) => ({ ...state, ...refusal }));
        if (refusal[bodyField]) setView("body");
      } else showError(error);
      return null;
    }
  };

  const handleSave = async () => {
    const result = await save();
    if (result) showSuccess(t("editor.saved"));
  };

  const handleSendTest = async () => {
    const result = await save();
    if (!result) return;
    sendTest.mutate(result.id, {
      onSuccess: ({ to }) => showSuccess(t("editor.testSent", { to })),
    });
  };

  const handleDelete = () => {
    if (!template) return;
    remove.mutate(template.id, {
      onSuccess: () => {
        showSuccess(t("editor.deleted"));
        onClose();
      },
      onSettled: () => setIsConfirmingDelete(false),
    });
  };

  const message = (field: TemplateField) => {
    const error = errors[field];
    return error && t(error.key, { ...error.values });
  };
  return {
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
  };
}
