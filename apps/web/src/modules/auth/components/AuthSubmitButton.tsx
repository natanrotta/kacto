import { FiArrowRight } from "@/design-system/foundations/icons";
import { Button } from "@chakra-ui/react";

interface AuthSubmitButtonProps {
  loading: boolean;
  loadingText: string;
  children: string;
  entry?: boolean;
}

export function AuthSubmitButton(props: AuthSubmitButtonProps) {
  const { entry, children, ...button } = props;
  return (
    <Button
      type="submit"
      size="lg"
      mt={entry ? 1 : 2}
      {...(entry && {
        h: "46px",
        fontWeight: "600",
        fontSize: "lg",
        borderRadius: "11px",
      })}
      {...button}
    >
      {children}
      {entry && <FiArrowRight aria-hidden />}
    </Button>
  );
}
