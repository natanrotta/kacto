import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@kacto/theme/fonts";
import { ChakraProvider } from "@chakra-ui/react";
import { App } from "./App";
import { loadMotion, refreshWhenSettled } from "./motion/gsap";
import { system } from "./theme";

void loadMotion();
refreshWhenSettled();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ChakraProvider value={system}>
      <App />
    </ChakraProvider>
  </StrictMode>,
);
