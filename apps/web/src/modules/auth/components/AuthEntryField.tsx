import { useState, type ReactNode } from "react";
import {
  Flex,
  Icon,
  IconButton,
  Input,
  InputGroup,
  type InputProps,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  FieldRoot,
  FieldLabel,
  FieldErrorText,
} from "@/design-system/primitives/field";
import {
  FiEye,
  FiEyeOff,
  FiLock,
  FiMail,
  FiUser,
} from "@/design-system/foundations/icons";

interface AuthEntryFieldProps extends InputProps {
  label: string;
  labelEnd?: ReactNode;
  error?: string;
}

export function AuthEntryField({
  label,
  labelEnd,
  error,
  type,
  ...input
}: AuthEntryFieldProps) {
  const { t } = useTranslation("common");
  const [visible, setVisible] = useState(false);
  const password = type === "password";
  const Glyph = password ? FiLock : type === "email" ? FiMail : FiUser;
  return (
    <FieldRoot invalid={!!error} gap="7px">
      <Flex align="center" justify="space-between" gap="2" w="full">
        <FieldLabel fontSize="md" fontWeight="600" color="text.secondary">
          {label}
        </FieldLabel>
        {labelEnd}
      </Flex>
      <InputGroup
        startElement={
          <Icon boxSize="16px" color="text.muted">
            <Glyph />
          </Icon>
        }
        endElement={
          password ? (
            <IconButton
              type="button"
              variant="ghost"
              size="sm"
              color="text.muted"
              aria-label={t(
                visible ? "forms.hidePassword" : "forms.showPassword",
              )}
              onClick={() => setVisible((v) => !v)}
            >
              {visible ? <FiEyeOff /> : <FiEye />}
            </IconButton>
          ) : undefined
        }
      >
        <Input
          {...input}
          type={password && visible ? "text" : type}
          h="44px"
          minH="44px"
          maxH="44px"
          ps="40px"
          fontSize={{ base: "16px", md: "md" }}
          borderRadius="10px"
        />
      </InputGroup>
      {error && <FieldErrorText>{error}</FieldErrorText>}
    </FieldRoot>
  );
}
