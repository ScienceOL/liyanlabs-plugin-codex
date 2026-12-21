import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  TextareaHTMLAttributes,
} from "react";

export function getLocale(): string;

export function useTranslation(): {
  i18n: { resolvedLanguage?: string };
};

export function useIsDarkMode(): boolean;

export type ButtonVariant =
  | "default"
  | "accent"
  | "destructive"
  | "warning"
  | "outline"
  | "secondary"
  | "soft"
  | "ghost"
  | "link";

export type ButtonSize =
  | "default"
  | "standard"
  | "xs"
  | "sm"
  | "sm-wide"
  | "md"
  | "lg"
  | "icon"
  | "icon-sm"
  | "icon-lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button(props: ButtonProps): ReactNode;

export interface StatefulButtonProps extends Omit<ButtonProps, "children"> {
  state?: "idle" | "loading" | "success" | "error";
  children: ReactNode;
  loadingText?: ReactNode;
  successText?: ReactNode;
  errorText?: ReactNode;
  icon?: ReactNode;
}

export function StatefulButton(props: StatefulButtonProps): ReactNode;

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  wrapperClassName?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  invalid?: boolean;
  chromeless?: boolean;
  onClear?: () => void;
}

export function Input(props: InputProps): ReactNode;

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  wrapperClassName?: string;
  chromeless?: boolean;
}

export function Textarea(props: TextareaProps): ReactNode;

export interface FieldGroupProps {
  label?: ReactNode;
  htmlFor?: string;
  labelSuffix?: ReactNode;
  labelExtra?: ReactNode;
  required?: boolean;
  hint?: ReactNode;
  hintId?: string;
  children: ReactNode;
  className?: string;
}

export function FieldGroup(props: FieldGroupProps): ReactNode;

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
  id?: string;
}

export function Switch(props: SwitchProps): ReactNode;

export interface LoaderProps {
  variant?: "comet" | "dots" | "spinner";
  size?: number;
  speed?: number;
  label?: string;
  "aria-hidden"?: boolean;
  "data-testid"?: string;
  className?: string;
}

export function Loader(props: LoaderProps): ReactNode;

export interface SelectProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  children?: ReactNode;
}

export function Select(props: SelectProps): ReactNode;

export interface SelectTriggerProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: "sm" | "default";
}

export function SelectTrigger(props: SelectTriggerProps): ReactNode;

export interface SelectContentProps {
  className?: string;
  children?: ReactNode;
}

export function SelectContent(props: SelectContentProps): ReactNode;

export interface SelectItemProps {
  value: string;
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function SelectItem(props: SelectItemProps): ReactNode;

export interface SelectValueProps {
  placeholder?: string;
}

export function SelectValue(props: SelectValueProps): ReactNode;

export interface AccordionProps {
  type: "single" | "multiple";
  collapsible?: boolean;
  defaultValue?: string | string[];
  className?: string;
  children?: ReactNode;
}

export function Accordion(props: AccordionProps): ReactNode;

export interface AccordionItemProps {
  value: string;
  className?: string;
  children?: ReactNode;
}

export function AccordionItem(props: AccordionItemProps): ReactNode;

export interface AccordionTriggerProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  showArrow?: boolean;
}

export function AccordionTrigger(props: AccordionTriggerProps): ReactNode;

export interface AccordionContentProps {
  className?: string;
  unstyled?: boolean;
  children?: ReactNode;
}

export function AccordionContent(props: AccordionContentProps): ReactNode;
