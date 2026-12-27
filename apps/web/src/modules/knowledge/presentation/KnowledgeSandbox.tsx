import { memo, useRef, useState } from "react";
import {
  Box,
  Button,
  Flex,
  Icon,
  IconButton,
  Portal,
  Stack,
  Text,
} from "@chakra-ui/react";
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
  FiChevronLeft,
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

export function KnowledgeSandbox({ canManage }: { canManage: boolean }) {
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
      <Portal>
        <DrawerTrigger asChild>
          <Button
            position="fixed"
            right="0"
            top="50%"
            translate="0 -50%"
            zIndex="sticky"
            borderRightRadius="0"
            borderLeftRadius="xl"
            flexDirection="column"
            gap="2.5"
            w="11"
            h="auto"
            py="4"
            px="0"
            shadow="lg"
            transition="width 180ms ease, opacity 160ms ease"
            opacity={open ? 0 : 1}
            _hover={{ w: "12" }}
            _motionReduce={{ transition: "none" }}
          >
            <FiMessageCircle />
            <Text
              as="span"
              css={{ writingMode: "vertical-rl" }}
              letterSpacing="0.03em"
              fontSize="sm"
            >
              {t("sandbox")}
            </Text>
            <FiChevronLeft />
          </Button>
        </DrawerTrigger>
      </Portal>
      {!canManage && (
        <Flex justify="center" py="16">
          <Button onClick={() => setOpen(true)}>
            <FiMessageCircle />
            {t("open")}
          </Button>
        </Flex>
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
  return (
    <>
      <DrawerHeader borderBottomWidth="1px" borderColor="border.subtle" pe="14">
        <Flex align="center" gap="3" w="full">
          <PageIconTile icon={FiMessageCircle} />
          <DrawerTitle>{t("sandbox")}</DrawerTitle>
          {search.variables && (
            <Button
              size="xs"
              ms="auto"
              variant="ghost"
              onClick={() => {
                setQuestion("");
                search.reset();
                input.current?.focus();
              }}
            >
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
          <Stack gap="3" align="center" my="auto" textAlign="center" px="4">
            <Flex
              bg="bg.brand.subtle"
              color="text.primary"
              p="4"
              borderRadius="2xl"
            >
              <Icon as={FiBookOpen} boxSize="7" />
            </Flex>
            <Text fontWeight="semibold" fontSize="lg">
              {t("intro")}
            </Text>
            <Text fontSize="sm" color="text.muted" maxW="300px">
              {t("explain")}
            </Text>
          </Stack>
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
                <Text fontSize="sm">{t("noMatch")}</Text>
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
