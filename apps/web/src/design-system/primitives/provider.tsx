import { ChakraProvider } from "@chakra-ui/react";
import { system } from "@/design-system/foundations/theme";
import {
  ColorModeProvider,
  type ColorModeProviderProps,
} from "@/design-system/primitives/color-mode";

export function Provider(props: ColorModeProviderProps) {
  return (
    <ChakraProvider value={system}>
      <ColorModeProvider {...props} />
    </ChakraProvider>
  );
}
