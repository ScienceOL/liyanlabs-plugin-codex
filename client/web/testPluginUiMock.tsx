import React, { createContext, useContext } from "react";

let currentLocale = "en";

export function setTestLocale(locale: string) {
  currentLocale = locale;
}

export function getLocale() {
  return currentLocale;
}

export function useTranslation() {
  return { i18n: { resolvedLanguage: currentLocale } };
}

export function useIsDarkMode() {
  return false;
}

export function Button({
  children,
  variant: _variant,
  size: _size,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: string;
  size?: string;
}) {
  return <button {...rest}>{children}</button>;
}

export function StatefulButton({
  children,
  state,
  loadingText,
  errorText,
  successText,
  variant: _variant,
  size: _size,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  state?: string;
  loadingText?: React.ReactNode;
  errorText?: React.ReactNode;
  successText?: React.ReactNode;
  variant?: string;
  size?: string;
}) {
  const label =
    state === "loading"
      ? (loadingText ?? children)
      : state === "error"
        ? (errorText ?? children)
        : state === "success"
          ? (successText ?? children)
          : children;
  return <button {...rest}>{label}</button>;
}

export function Input({
  onClear: _onClear,
  wrapperClassName: _wrapperClassName,
  leading: _leading,
  trailing: _trailing,
  invalid: _invalid,
  chromeless: _chromeless,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & {
  onClear?: () => void;
  wrapperClassName?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  invalid?: boolean;
  chromeless?: boolean;
}) {
  return <input {...rest} />;
}

export function Textarea({
  wrapperClassName: _wrapperClassName,
  chromeless: _chromeless,
  ...rest
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  wrapperClassName?: string;
  chromeless?: boolean;
}) {
  return <textarea {...rest} />;
}

export function FieldGroup({
  label,
  htmlFor,
  children,
}: {
  label?: React.ReactNode;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      {label ? <label htmlFor={htmlFor}>{label}</label> : null}
      {children}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
}) {
  return (
    <input
      type="checkbox"
      aria-label={ariaLabel}
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
    />
  );
}

export function Loader({ label = "Loading" }: { label?: string }) {
  return <span role="status" aria-label={label} />;
}

const SelectContext = createContext<{
  value?: string;
  onValueChange?: (value: string) => void;
  ariaLabel?: string;
}>({});

export function Select({
  value,
  onValueChange,
  children,
}: {
  value?: string;
  onValueChange?: (value: string) => void;
  children?: React.ReactNode;
}) {
  let triggerLabel: string | undefined;
  const items: Array<{ value: string; label: React.ReactNode }> = [];

  function collect(nodes: React.ReactNode) {
    React.Children.forEach(nodes, (child) => {
      if (!React.isValidElement(child)) return;
      const props = child.props as Record<string, unknown>;
      if (child.type === SelectTrigger && typeof props["aria-label"] === "string") {
        triggerLabel = props["aria-label"];
      }
      if (child.type === SelectItem && typeof props.value === "string") {
        items.push({ value: props.value, label: props.children as React.ReactNode });
      }
      if (props.children) collect(props.children as React.ReactNode);
    });
  }
  collect(children);

  return (
    <SelectContext.Provider value={{ value, onValueChange, ariaLabel: triggerLabel }}>
      <select
        aria-label={triggerLabel}
        value={value ?? ""}
        onChange={(event) => onValueChange?.(event.target.value)}
      >
        {items.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
    </SelectContext.Provider>
  );
}

export function SelectTrigger({
  children,
}: {
  children?: React.ReactNode;
  size?: string;
  "aria-label"?: string;
}) {
  return <>{children}</>;
}

export function SelectContent({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

export function SelectItem({
  children,
}: {
  value: string;
  children?: React.ReactNode;
}) {
  return <>{children}</>;
}

export function SelectValue({ placeholder }: { placeholder?: string }) {
  const ctx = useContext(SelectContext);
  return <>{ctx.value || placeholder}</>;
}

export function Accordion({ children }: { children?: React.ReactNode }) {
  return <div>{children}</div>;
}

export function AccordionItem({ children }: { children?: React.ReactNode }) {
  return <div>{children}</div>;
}

export function AccordionTrigger({
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest}>
      {children}
    </button>
  );
}

export function AccordionContent({ children }: { children?: React.ReactNode }) {
  return <div>{children}</div>;
}
