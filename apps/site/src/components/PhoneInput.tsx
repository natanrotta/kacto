import { useId, useMemo, useRef, useState } from "react";
import { chakra, Flex, Input, Popover } from "@chakra-ui/react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import {
  AsYouType,
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/min";
import { SITE_LEAD_LIMITS } from "@kacto/shared-types";
import { useCopy } from "../content";
import "../theme/phone.css";

export type PhoneDraft = { country: CountryCode; number: string };

type Props = {
  value: PhoneDraft;
  disabled: boolean;
  invalid: boolean;
  onChange: (value: PhoneDraft) => void;
};

const preferred: CountryCode[] = ["BR", "PT", "US", "AR", "UY", "PY", "CL"];
const flag = (code: CountryCode) =>
  String.fromCodePoint(
    ...Array.from(code, (letter) => 0x1f1a5 + letter.charCodeAt(0)),
  );
const fold = (value: string) =>
  value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function formatNumber(value: string, country: CountryCode): PhoneDraft {
  // Keep an incomplete international prefix editable until its region is known.
  if (value.trimStart().startsWith("+")) {
    const parsed = parsePhoneNumberFromString(value, { extract: false });
    if (!parsed?.country || parsed.ext) return { country, number: value };
    country = parsed.country;
    value = parsed.nationalNumber;
  }
  const digits = value.replace(/\D/g, "");
  if (country !== "BR") return { country, number: digits };
  const local =
    digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits;
  const number = local.length <= 2 ? local : new AsYouType("BR").input(local);
  return { country, number };
}

export function PhoneInput({ value, disabled, invalid, onChange }: Props) {
  const { language, form: c } = useCopy();
  const { country, number } = value;
  const names = useMemo(
    () => new Intl.DisplayNames([language], { type: "region" }),
    [language],
  );
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const picked = useRef(false);
  const choose = (next: CountryCode) => {
    picked.current = true;
    onChange(formatNumber(number.replace(/^\+/, ""), next));
    setOpen(false);
    input.current?.focus();
  };

  return (
    <Popover.Root
      lazyMount
      unmountOnExit
      portalled={false}
      open={open && !disabled}
      onOpenChange={({ open }) => {
        if (open) picked.current = false;
        setOpen(open);
      }}
      finalFocusEl={() => (picked.current ? input.current : null)}
      initialFocusEl={() => search.current}
      positioning={{
        placement: "top-start",
        strategy: "fixed",
        sameWidth: true,
        hideWhenDetached: true,
        gutter: 7,
      }}
    >
      <Popover.Anchor asChild>
        <Flex
          className="phoneField"
          data-open={open}
          data-invalid={invalid}
          data-disabled={disabled}
        >
          <Popover.Trigger asChild>
            <button
              type="button"
              disabled={disabled}
              className="phoneCountry"
              aria-label={
                c.phoneCountry +
                " · " +
                names.of(country) +
                " +" +
                getCountryCallingCode(country)
              }
            >
              <span aria-hidden>{flag(country)}</span>+
              {getCountryCallingCode(country)}
              <ChevronDown size={14} aria-hidden />
            </button>
          </Popover.Trigger>
          <Input
            unstyled
            name="phone"
            ref={input}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            disabled={disabled}
            maxLength={SITE_LEAD_LIMITS.phone}
            placeholder={country === "BR" ? "(00) 00000-0000" : c.phoneNumber}
            value={number}
            onChange={(e) => onChange(formatNumber(e.target.value, country))}
          />
          {number && (
            <button
              type="button"
              disabled={disabled}
              className="clearPhone"
              aria-label={c.clearPhone}
              onClick={() => {
                onChange({ country, number: "" });
                input.current?.focus();
              }}
            >
              <X size={17} aria-hidden />
            </button>
          )}
        </Flex>
      </Popover.Anchor>
      <Popover.Positioner>
        <Popover.Content
          className="countryMenu"
          aria-label={c.countries}
          width="full"
          p="0"
          borderRadius="14px"
          overflow="hidden"
        >
          <CountryList
            country={country}
            names={names}
            searchRef={search}
            choose={choose}
          />
        </Popover.Content>
      </Popover.Positioner>
    </Popover.Root>
  );
}

function CountryList({
  country,
  names,
  searchRef,
  choose,
}: {
  country: CountryCode;
  names: Intl.DisplayNames;
  searchRef: React.RefObject<HTMLInputElement | null>;
  choose: (next: CountryCode) => void;
}) {
  const { language, form: c } = useCopy();
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(-1);
  const id = useId();
  const countries = useMemo(() => {
    const collator = new Intl.Collator(language);
    const rest = getCountries().filter((code) => !preferred.includes(code));
    const name = (code: CountryCode) => names.of(code) ?? code;
    rest.sort((a, b) => collator.compare(name(a), name(b)));
    return [...preferred, ...rest].map((code) => ({
      code,
      name: name(code),
      dial: getCountryCallingCode(code),
      match: fold(name(code)),
    }));
  }, [names, language]);
  const query = fold(search);
  const shown = countries.filter(
    ({ code, dial, match }) =>
      match.includes(query) ||
      code.toLowerCase() === query ||
      dial.startsWith(query.replace(/^\+/, "")),
  );
  const current = shown[active];
  return (
    <>
      <label className="countrySearch">
        <Search size={17} aria-hidden />
        <chakra.input
          ref={searchRef}
          value={search}
          placeholder={c.phoneSearch}
          aria-label={c.phoneSearch}
          role="combobox"
          aria-expanded
          aria-controls={id}
          aria-autocomplete="list"
          autoComplete="off"
          aria-activedescendant={current ? id + current.code : undefined}
          onChange={(e) => {
            setSearch(e.target.value);
            setActive(-1);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter") {
              e.preventDefault();
              const option = current ?? shown[0];
              if (option) choose(option.code);
            } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              if (!shown.length) return;
              const next =
                e.key === "ArrowDown"
                  ? (active + 1) % shown.length
                  : active <= 0
                    ? shown.length - 1
                    : active - 1;
              setActive(next);
              document
                .getElementById(id + shown[next].code)
                ?.scrollIntoView({ block: "nearest", behavior: "instant" });
            }
          }}
        />
      </label>
      <div
        id={id}
        role="listbox"
        aria-label={c.countries}
        className="countryList"
        key={query}
      >
        {shown.map(({ code, name, dial }) => (
          <button
            type="button"
            key={code}
            id={id + code}
            role="option"
            aria-selected={code === country}
            tabIndex={-1}
            data-active={current?.code === code}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(code)}
          >
            <span aria-hidden>{flag(code)}</span>
            <span>{name}</span>
            <span>+{dial}</span>
            {country === code && <Check size={16} aria-hidden />}
          </button>
        ))}
      </div>
      {!shown.length && <p role="status">{c.noCountry}</p>}
    </>
  );
}
