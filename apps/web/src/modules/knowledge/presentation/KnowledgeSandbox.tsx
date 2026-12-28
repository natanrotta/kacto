import {
  EmptyState,
  SearchEmptyState,
} from "@/shared/components/ui/EmptyState";
import { memo, useRef, useState } from "react";
import { Box, Button, Flex, Icon, IconButton, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { KnowledgeReference } from "@pingo/shared-types";
import {
  DrawerBody,
  DrawerCloseTrigger,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerRoot,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  FiArrowUp,
  FiFileText,
  FiMessageCircle,
  FiBookOpen,
} from "@/shared/components/icons";
import { FormField } from "@/shared/components/forms/FormField";
import { PageIconTile } from "@/shared/components/ui/PageIconTile";
import { useKnowledgeSearch } from "../application/query/useKnowledge";

const Reference = memo(function Reference({
  item,
}: {
  item: KnowledgeReference;
}) {
  const { t } = useTranslation("settings", { keyPrefix: "knowledge" });
  return (
    <Box
      borderWidth="1px"
      borderColor="border.subtle"
      borderRadius="lg"
      p="3.5"
      bg="bg.surface"
    >
      <Flex align="center" gap="1.5" color="text.secondary" mb="2">
        <Icon as={FiFileText} flexShrink={0} />
        <Text fontSize="xs" fontWeight="medium" overflowWrap="anywhere">
          {item.name} · {t("passage", { number: item.passage })}
        </Text>
      </Flex>
      <Text
        fontSize="sm"
        color="text.primary"
        whiteSpace="pre-wrap"
        overflowWrap="anywhere"
      >
        {item.excerpt}
      </Text>
    </Box>
  );
});

export function KnowledgeSandbox({
  canManage = false,
}: {
  canManage?: boolean;
}) {
  const { t } = useTranslation("settings", { keyPrefix: "knowledge" });
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <DrawerRoot
      open={open}
      onOpenChange={({ open }) => setOpen(open)}
      placement="end"
      size="md"
      lazyMount
      unmountOnExit
      initialFocusEl={() => input.current}
    >
      {canManage ? (
        <DrawerTrigger asChild>
          <Button size="sm" variant="outline">
            <FiMessageCircle />
            {t("sandbox")}
          </Button>
        </DrawerTrigger>
      ) : (
        <EmptyState
          icon={FiBookOpen}
          title={t("intro")}
          description={t("explain")}
          actionLabel={t("open")}
          onAction={() => setOpen(true)}
        />
      )}
      <DrawerContent
        maxW={{ base: "100vw", md: "460px" }}
        _motionReduce={{ animation: "none" }}
      >
        <SandboxConversation input={input} />
        <DrawerCloseTrigger />
      </DrawerContent>
    </DrawerRoot>
  );
}

function SandboxConversation({
  input,
}: {
  input: React.RefObject<HTMLInputElement | null>;
}) {
  const { t } = useTranslation("settings", { keyPrefix: "knowledge" });
  const [question, setQuestion] = useState("");
  const search = useKnowledgeSearch();
  const body = useRef<HTMLDivElement>(null);
  function clear() {
    setQuestion("");
    search.reset();
    input.current?.focus();
  }
  return (
    <>
      <DrawerHeader borderBottomWidth="1px" borderColor="border.subtle" pe="14">
        <Flex align="center" gap="3" w="full">
          <PageIconTile icon={FiMessageCircle} />
          <DrawerTitle>{t("sandbox")}</DrawerTitle>
          {search.variables && (
            <Button size="xs" ms="auto" variant="ghost" onClick={clear}>
              {t("clear")}
            </Button>
          )}
        </Flex>
      </DrawerHeader>
      <DrawerBody
        ref={body}
        display="flex"
        flexDirection="column"
        py="5"
        gap="4"
        aria-live="polite"
      >
        {!search.variables ? (
          <Box my="auto">
            <EmptyState
              icon={FiBookOpen}
              title={t("intro")}
              description={t("explain")}
            />
          </Box>
        ) : (
          <>
            <Box
              alignSelf="flex-end"
              maxW="90%"
              bg="bg.brand.solid"
              color="text.onBrand"
              px="4"
              py="2.5"
              borderRadius="2xl"
              borderBottomRightRadius="sm"
              fontSize="sm"
              overflowWrap="anywhere"
            >
              {search.variables}
            </Box>
            {search.isPending && (
              <Text fontSize="sm" color="text.muted">
                {t("searching")}
              </Text>
            )}
            {search.isError && (
              <Text fontSize="sm" color="status.error.fg">
                {t("searchError")}
              </Text>
            )}
            {search.data &&
              (search.data.references.length === 0 ? (
                <SearchEmptyState title={t("noMatch")} onClear={clear} />
              ) : (
                <>
                  <Text color="text.muted" fontSize="xs">
                    {t("text")}
                  </Text>
                  {search.data.references.map((item) => (
                    <Reference
                      key={item.fileId + "-" + item.passage}
                      item={item}
                    />
                  ))}
                </>
              ))}
          </>
        )}
      </DrawerBody>
      <DrawerFooter
        display="block"
        borderTopWidth="1px"
        borderColor="border.subtle"
      >
        <form
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault();
            if (!question.trim() || search.isPending) return;
            search.mutate(question.trim());
            setQuestion("");
            body.current?.scrollTo({ top: 0 });
            input.current?.focus();
          }}
        >
          <Flex gap="2" align="center">
            <FormField
              ref={input}
              flex="1"
              value={question}
              onChange={setQuestion}
              aria-label={t("question")}
              placeholder={t("placeholder")}
              maxLength={500}
            />
            <IconButton
              type="submit"
              loading={search.isPending}
              disabled={!question.trim()}
              aria-label={t("ask")}
            >
              <FiArrowUp />
            </IconButton>
          </Flex>
        </form>
        <Text
          fontSize="xs"
          color="text.muted"
          mt="2.5"
          pe={import.meta.env.DEV ? "12" : undefined}
          lineHeight="1.5"
        >
          {t("privacy")}
        </Text>
      </DrawerFooter>
    </>
  );
}
