import { IconButton } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { FiArrowUpRight } from "@/design-system/foundations/icons";

export function PanelLink({ to, label }: { to: string; label: string }) {
  return (
    <IconButton
      variant="ghost"
      size="xs"
      aria-label={label}
      title={label}
      asChild
    >
      <Link to={to}>
        <FiArrowUpRight />
      </Link>
    </IconButton>
  );
}
