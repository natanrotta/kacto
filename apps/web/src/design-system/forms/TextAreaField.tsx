import { memo, type ReactNode, type Ref } from "react";
import { Textarea, type TextareaProps } from "@chakra-ui/react";
import { Field } from "@/design-system/primitives/field";

interface TextAreaFieldProps extends Omit<TextareaProps, "onChange" | "value"> {
  label?: ReactNode;
  value: string;
  error?: string;
  /** Optional helper copy rendered under the textarea when no error is present. */
  helperText?: string;
  onChange: (value: string) => void;
  /** Takes the height a flex column leaves it: a text as long as a page. It is
   *  then not resized by hand. */
  isFill?: boolean;
  /** The field itself: to focus it, or to write where its cursor is. */
  ref?: Ref<HTMLTextAreaElement>;
}

function TextAreaFieldComponent({
  label,
  value,
  error,
  helperText,
  onChange,
  isFill = false,
  ref,
  ...props
}: TextAreaFieldProps) {
  return (
    <Field
      invalid={Boolean(error)}
      label={label}
      errorText={error}
      helperText={error ? undefined : helperText}
      flex={isFill ? "1" : undefined}
      minH={isFill ? "0" : undefined}
    >
      <Textarea
        ref={ref}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        flex={isFill ? "1" : undefined}
        resize={isFill ? "none" : undefined}
        {...props}
      />
    </Field>
  );
}

export const TextAreaField = memo(TextAreaFieldComponent);
