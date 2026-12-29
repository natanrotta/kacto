import { Box, Grid, chakra } from "@chakra-ui/react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

const Tab = chakra(Link);
export function AuthTabs({ active }: { active: "signIn" | "register" }) {
  const { t } = useTranslation("auth");
  const { state } = useLocation();
  return (
    <Grid
      as="nav"
      position="relative"
      templateColumns="1fr 1fr"
      p="1"
      borderRadius="12px"
      bg="bg.hover"
      mb="26px"
    >
      <Box
        aria-hidden
        position="absolute"
        left={1}
        top={1}
        bottom={1}
        w="calc(50% - 4px)"
        bg="bg.surface"
        borderRadius="9px"
        boxShadow="sm"
        transform={active === "register" ? "translateX(100%)" : "none"}
        _motionSafe={{ transition: "transform 260ms ease" }}
      />
      {(["signIn", "register"] as const).map((key) => {
        const selected = active === key;
        return (
          <Tab
            key={key}
            to={ROUTE_PATHS[key]}
            aria-current={selected ? "page" : undefined}
            state={state}
            replace={selected}
            display="grid"
            placeItems="center"
            h="36px"
            borderRadius="9px"
            position="relative"
            color={selected ? "text.primary" : "text.muted"}
            fontWeight="600"
            fontSize="md"
            _hover={{ color: "text.primary" }}
            focusVisibleRing="outside"
          >
            {t(`${key}.button`)}
          </Tab>
        );
      })}
    </Grid>
  );
}
