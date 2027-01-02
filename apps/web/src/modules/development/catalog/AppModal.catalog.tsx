import { FileSelectionModal } from "@/design-system/overlays/FileSelectionModal";
import { Button, Flex, Text, useDisclosure } from "@chakra-ui/react";
import { FiPlus, FiX } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { useNotify } from "@/shared/hooks/useNotify";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/modules/development/catalog/entry";

function OverlaySection() {
  const modal = useDisclosure();
  const confirm = useDisclosure();
  const typedConfirm = useDisclosure();
  const { showSuccess, showInfo, showWarning, showError } = useNotify();

  return (
    <>
      <Flex gap={3} wrap="wrap">
        <Button size="sm" variant="outline" onClick={modal.onOpen}>
          Abrir modal
        </Button>
        <Button size="sm" variant="outline" onClick={confirm.onOpen}>
          Abrir confirmação
        </Button>
        <Button size="sm" variant="outline" onClick={typedConfirm.onOpen}>
          Abrir confirmação digitada
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => showSuccess("Salvo com sucesso")}
        >
          Toast success
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => showInfo("Informação")}
        >
          Toast info
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => showWarning("Atenção")}
        >
          Toast warning
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            showError(new Error("Algo deu errado"), "Algo deu errado")
          }
        >
          Toast error
        </Button>
      </Flex>
      <AppModal
        isOpen={modal.open}
        onClose={modal.onClose}
        title="Novo dispositivo"
        description="Um nome para reconhecer o número."
        primaryActionLabel="Criar"
        primaryActionIcon={<FiPlus aria-hidden />}
        cancelActionIcon={<FiX aria-hidden />}
        onPrimaryAction={modal.onClose}
      >
        <Text>Conteúdo do modal.</Text>
      </AppModal>
      <ConfirmDialog
        isOpen={confirm.open}
        onClose={confirm.onClose}
        onConfirm={confirm.onClose}
        title="Excluir dispositivo?"
        description="Esta ação não pode ser desfeita."
      />
      <ConfirmDialog
        isOpen={typedConfirm.open}
        onClose={typedConfirm.onClose}
        onConfirm={typedConfirm.onClose}
        title="Excluir Dados da empresa?"
        description="12 contatos vão perder os dados."
        typeToConfirm="Dados da empresa"
      />
    </>
  );
}

const DialogExample = editable(AppModal, {
  title: "text",
  description: "text",
  size: ["xs", "sm", "md", "lg", "xl"],
  hideFooter: false,
});
const ConfirmExample = editable(ConfirmDialog, {
  title: "text",
  description: "text",
  confirmLabel: "text",
  isDanger: false,
  isLoading: false,
  isLocked: false,
});
function OpenDialog({
  confirm = false,
  danger = false,
}: {
  confirm?: boolean;
  danger?: boolean;
}) {
  const modal = useDisclosure();
  return (
    <>
      <Button onClick={modal.onOpen}>
        {confirm ? "Abrir confirmação" : "Abrir modal"}
      </Button>
      {confirm ? (
        <ConfirmExample
          isOpen={modal.open}
          onClose={modal.onClose}
          onConfirm={modal.onClose}
          isDanger={danger}
          title={danger ? "Excluir contato?" : "Confirmar alteração?"}
          description="Confira os dados antes de continuar."
          confirmLabel={danger ? "Excluir" : "Confirmar"}
        />
      ) : (
        <DialogExample
          isOpen={modal.open}
          onClose={modal.onClose}
          title="Detalhes do contato"
          description="Informações de contato"
          size="md"
          hideFooter
        >
          <Text>Ana Souza</Text>
        </DialogExample>
      )}
    </>
  );
}

function Notification({
  tone,
  message,
}: {
  tone: "success" | "info" | "warning" | "error";
  message: string;
}) {
  const { showSuccess, showInfo, showWarning, showError } = useNotify();
  const show = {
    success: showSuccess,
    info: showInfo,
    warning: showWarning,
    error: (text: string) => showError(new Error(text), text),
  };
  return (
    <Button variant="outline" onClick={() => show[tone](message)}>
      Mostrar notificação
    </Button>
  );
}

const Toast = editable(
  Notification,
  {
    tone: ["success", "info", "warning", "error"],
    message: "text",
  },
  { scenario: true },
);

function FileExample({
  title,
  confirmLabel,
}: {
  title: string;
  confirmLabel: string;
}) {
  const modal = useDisclosure();
  return (
    <>
      <Button variant="outline" onClick={modal.onOpen}>
        Selecionar arquivo
      </Button>
      {modal.open && (
        <FileSelectionModal
          title={title}
          confirmLabel={confirmLabel}
          onClose={modal.onClose}
          onConfirm={modal.onClose}
          dataCy="example-dropzone"
          accept="image/png,image/jpeg"
          validate={(file) =>
            !["image/jpeg", "image/png"].includes(file.type)
              ? "Selecione uma imagem JPG ou PNG."
              : file.size > 5 * 1024 * 1024
                ? "Escolha um arquivo de até 5 MB."
                : undefined
          }
          rules={
            <Text fontSize="sm" color="text.muted">
              JPG e PNG de até 5 MB
            </Text>
          }
        />
      )}
    </>
  );
}
const FileDialog = editable(
  FileExample,
  { title: "text", confirmLabel: "text" },
  { scenario: true },
);

export default {
  avoid:
    "Evite pedir confirmação para ações que podem ser desfeitas imediatamente.",
  example: sample("AppModal · props", () => <OpenDialog />),
  variants: [
    sample("Toast · useNotify", () => (
      <Toast tone="success" message="Alterações salvas" />
    )),
    sample("Seleção de arquivo", () => (
      <FileDialog title="Anexar arquivo" confirmLabel="Anexar" />
    )),
    sample("Confirmação", () => <OpenDialog confirm />),
    sample("Ação destrutiva", () => <OpenDialog confirm danger />),
  ],
  id: "overlays",
  title: "Sobreposições",
  group: "sobreposicoes",
  components: ["AppModal", "ConfirmDialog", "FileSelectionModal"],
  description:
    "Formulários modais, confirmação simples ou digitada e notificações.",
  rule: "Use confirmação digitada para ações de alto impacto. O foco inicial deve favorecer o cancelamento. Use isLocked durante o envio de uma ação irreversível.",
  order: 130,
  Preview: OverlaySection,
} satisfies CatalogEntry;
