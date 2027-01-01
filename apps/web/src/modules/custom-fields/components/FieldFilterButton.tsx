import {
  Fragment,
  useLayoutEffect,
  memo,
  useCallback,
  useRef,
  useState,
} from "react";
import {
  Box,
  Button,
  Flex,
  Icon,
  Skeleton,
  Stack,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  MAX_FIELD_CONDITIONS,
  type FieldConditionDTO,
  type FieldFilterDTO,
} from "@kacto/shared-types";
import {
  FiSliders,
  FiPlus,
  FiInfo,
  FiCheck,
  FiRotateCcw,
} from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { CountBadge } from "@/design-system/data/CountBadge";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
import { PageIconTile } from "@/design-system/layout/PageIconTile";
import { usePopIn } from "@/design-system/motion";
import type { RecordKind } from "@/modules/custom-fields/domain/entities/CustomField";
import {
  fieldKey,
  useFilterFields,
  type StageOption,
} from "@/modules/custom-fields/hooks/useFilterFields";
import { conditionProblem } from "@/modules/custom-fields/utils/fieldFilter";
import { FilterConditionRow } from "./FilterConditionRow";

interface Props {
  kind: RecordKind;
  stages?: readonly StageOption[];
  value?: FieldFilterDTO;
  onChange: (value?: FieldFilterDTO) => void;
}

export const FieldFilterButton = memo(function FieldFilterButton(props: Props) {
  const { t } = useTranslation("customFields");
  const { open, onOpen, onClose } = useDisclosure();
  const count = props.value?.conditions.length ?? 0;
  const badge = useRef<HTMLSpanElement>(null);
  usePopIn(badge, count > 0);
  return (
    <>
      <Button
        variant="outline"
        data-cy="field-filters"
        aria-haspopup="dialog"
        data-active={count > 0 || undefined}
        aria-expanded={open}
        borderColor={count ? "border.brand" : undefined}
        bg={count ? "bg.brand.subtle" : undefined}
        color={count ? "text.brand" : undefined}
        onClick={onOpen}
      >
        <Icon boxSize="3.5" color={count ? "inherit" : "text.muted"}>
          <FiSliders aria-hidden />
        </Icon>
        {t("filter.title")}
        {count > 0 && (
          <Box as="span" ref={badge}>
            <CountBadge count={count} />
          </Box>
        )}
      </Button>
      {open && <FieldFilterEditor {...props} onClose={onClose} />}
    </>
  );
});

/** A new draft on each opening. Closing without applying leaves the list intact. */
function FieldFilterEditor({
  kind,
  stages,
  value,
  onChange,
  onClose,
}: Props & { onClose: () => void }) {
  const { t } = useTranslation("customFields");
  const { choices, byKey, query } = useFilterFields(kind, stages);
  const [match, setMatch] = useState<FieldFilterDTO["match"]>(
    value?.match ?? "all",
  );
  const [rows, setRows] = useState(() =>
    (value?.conditions ?? [null]).map((condition, id) => ({ id, condition })),
  );
  const nextId = useRef(rows.length);
  const addButton = useRef<HTMLButtonElement>(null);
  const previousCount = useRef(rows.length);
  useLayoutEffect(() => {
    if (rows.length > previousCount.current) {
      addButton.current?.scrollIntoView?.({ block: "nearest" });
    }
    previousCount.current = rows.length;
  }, [rows.length]);
  const update = useCallback((id: number, condition: FieldConditionDTO) => {
    setRows((current) =>
      current.map((row) => (row.id === id ? { id, condition } : row)),
    );
  }, []);
  const remove = useCallback((id: number) => {
    setRows((current) => current.filter((row) => row.id !== id));
  }, []);
  const add = () => {
    const id = nextId.current++;
    setRows((current) => [...current, { id, condition: null }]);
  };
  const checked = rows.map(({ condition, id }) => {
    const choice = condition ? byKey.get(fieldKey(condition)) : undefined;
    return {
      id,
      condition,
      choice,
      problem: condition ? conditionProblem(condition, choice) : "empty",
    } as const;
  });
  const apply = () => {
    const conditions = rows.flatMap(({ condition }) =>
      condition ? [condition] : [],
    );
    if (!conditions.length || conditions.length !== rows.length) return;
    onChange({
      match,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      conditions,
    });
    onClose();
  };
  return (
    <AppModal
      isOpen
      onClose={onClose}
      title={t("filter.title")}
      titleIcon={<PageIconTile icon={FiSliders} />}
      description={t("filter.description")}
      maxW="890px"
      isBodyFlush
      scrollBehavior="inside"
      primaryActionLabel={t("filter.apply")}
      primaryActionIcon={<FiCheck aria-hidden />}
      onPrimaryAction={apply}
      submitOnEnter
      isPrimaryDisabled={checked.some(({ problem }) => problem !== null)}
      footerLeft={
        value ? (
          <Button
            variant="ghost"
            onClick={() => {
              onChange(undefined);
              onClose();
            }}
          >
            <FiRotateCcw />
            {t("filter.clear")}
          </Button>
        ) : (
          <Flex
            gap="1.5"
            align="center"
            color="text.muted"
            fontSize="xs"
            hideBelow="md"
          >
            <FiInfo />
            {t("filter.hint")}
          </Flex>
        )
      }
    >
      <Stack
        gap="4"
        bg="bg.subtle"
        px={{ base: "3", md: "5" }}
        py="5"
        minH="full"
      >
        {query.isError && (
          <Flex align="center" gap="2" wrap="wrap">
            <Text color="status.error.fg" fontSize="sm">
              {t("loadError.title")}
            </Text>
            <Button
              size="xs"
              variant="outline"
              onClick={() => void query.refetch()}
            >
              {t("loadError.retry")}
            </Button>
          </Flex>
        )}
        <Flex gap="3" align="center" justify="space-between" wrap="wrap">
          <Flex gap="2" align="center">
            <Text fontWeight="semibold" fontSize="sm">
              {t("filter.rules")}
            </Text>
            <Text
              fontSize="xs"
              color="text.muted"
              fontVariantNumeric="tabular-nums"
            >
              {rows.filter(({ condition }) => condition !== null).length} /{" "}
              {MAX_FIELD_CONDITIONS}
            </Text>
          </Flex>
          <SegmentedControl<FieldFilterDTO["match"]>
            value={match}
            ariaLabel={t("filter.match")}
            onChange={setMatch}
            options={[
              { value: "all", label: t("filter.all") },
              { value: "any", label: t("filter.any") },
            ]}
          />
        </Flex>
        <Stack gap="0">
          {query.isLoading ? (
            <Skeleton h="24" borderRadius="xl" />
          ) : (
            checked.map((row, index) => (
              <Fragment key={row.id}>
                {index > 0 && (
                  <Flex
                    position="relative"
                    h="8"
                    align="center"
                    pl="7"
                    _before={{
                      content: '""',
                      position: "absolute",
                      h: "full",
                      left: "11",
                      borderLeftWidth: "1px",
                      borderColor: "border.strong",
                    }}
                  >
                    <Box
                      position="relative"
                      w="8"
                      textAlign="center"
                      fontSize="2xs"
                      fontWeight="semibold"
                      color="text.brand"
                      borderWidth="1px"
                      borderColor="border.default"
                      borderRadius="md"
                      bg="bg.surface"
                    >
                      {t(match === "all" ? "filter.and" : "filter.or")}
                    </Box>
                  </Flex>
                )}
                <FilterConditionRow
                  {...row}
                  choices={choices}
                  onChange={update}
                  onRemove={rows.length > 1 ? remove : undefined}
                />
              </Fragment>
            ))
          )}
        </Stack>
        <Button
          ref={addButton}
          variant="outline"
          color="text.brand"
          alignSelf="start"
          borderStyle="dashed"
          bg="bg.surface"
          onClick={add}
          data-cy="add-filter-condition"
          _hover={{ bg: "bg.brand.subtle", borderColor: "border.brand" }}
          disabled={rows.length >= MAX_FIELD_CONDITIONS || query.isLoading}
        >
          <FiPlus aria-hidden />
          {t("filter.add")}
        </Button>
      </Stack>
    </AppModal>
  );
}
