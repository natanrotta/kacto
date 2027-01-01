import { Fragment, memo, type Ref } from "react";
import { Icon, IconButton } from "@chakra-ui/react";
import {
  MenuContent,
  MenuItem,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
} from "@/design-system/primitives/menu";
import { FiMoreVertical } from "@/design-system/foundations/icons";
import type { IconType } from "@/design-system/foundations/icons";
import type { RowMenuPlacement } from "@/design-system/overlays/menuPlacement";
import { useTranslation } from "react-i18next";

export interface ActionMenuItem {
  label: string;
  icon?: IconType;
  onClick: () => void;
  isDisabled?: boolean;
  isDanger?: boolean;
}

interface ActionMenuProps {
  items: ActionMenuItem[];
  /** The accessible name of the button ("Ações de Vendas"). */
  triggerLabel?: string;
  triggerRef?: Ref<HTMLButtonElement>;
  disabled?: boolean;
  /** Fixed side to open on, with no flipping: a row decides it by its place
   *  in the list (`rowMenuPlacement`), so it never depends on a measurement. */
  placement?: RowMenuPlacement;
  /** Keep the menu inside a parent dialog and out of its scrolling flow. */
  portalled?: boolean;
}

function ActionMenuComponent({
  items,
  triggerLabel,
  triggerRef,
  disabled,
  placement,
  portalled = true,
}: ActionMenuProps) {
  const { t } = useTranslation("common");
  const normalItems = items.filter((item) => !item.isDanger);
  const dangerItems = items.filter((item) => item.isDanger);

  return (
    <MenuRoot
      positioning={{
        ...(placement && { placement, flip: false }),
        ...(!portalled && { strategy: "fixed", hideWhenDetached: true }),
      }}
    >
      {/* v3 drives the trigger with `asChild` instead of v2's `as={IconButton}`,
          and every item needs a stable `value` (it is the selection key). */}
      <MenuTrigger asChild>
        <IconButton
          ref={triggerRef}
          disabled={disabled}
          aria-label={triggerLabel ?? t("actions.actions")}
          // The recipe's `quiet` icon tool (`.ib`), outside Chakra's typegen.
          variant={"quiet" as "ghost"}
          size="sm"
        >
          <FiMoreVertical />
        </IconButton>
      </MenuTrigger>
      <MenuContent portalled={portalled}>
        {[...normalItems, ...dangerItems].map((item, index) => (
          <Fragment key={item.label}>
            {index === normalItems.length && index > 0 && <MenuSeparator />}
            <MenuItem
              value={item.label}
              onClick={item.onClick}
              disabled={item.isDisabled}
              {...(item.isDanger && {
                color: "status.error.fg",
                _highlighted: {
                  bg: "status.error.bg",
                  color: "status.error.fg",
                },
              })}
            >
              {item.icon && (
                <Icon
                  boxSize="15px"
                  color={item.isDanger ? "status.error.fg" : undefined}
                >
                  <item.icon />
                </Icon>
              )}
              {item.label}
            </MenuItem>
          </Fragment>
        ))}
      </MenuContent>
    </MenuRoot>
  );
}

export const ActionMenu = memo(ActionMenuComponent);
