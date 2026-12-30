import type { ReactNode } from "react";

export function getLocale(): string;

export function useTranslation(): {
  i18n: { resolvedLanguage?: string };
};

export type StyleValue =
  | Record<string, unknown>
  | false
  | null
  | undefined
  | ReadonlyArray<StyleValue>;

export interface ViewProps {
  style?: StyleValue;
  children?: ReactNode;
  testID?: string;
  accessibilityRole?: string;
  accessibilityLabel?: string;
}

export function View(props: ViewProps): ReactNode;

export interface TextProps {
  style?: StyleValue;
  children?: ReactNode;
  numberOfLines?: number;
  selectable?: boolean;
  onPress?: () => void;
  accessibilityRole?: string;
}

export function Text(props: TextProps): ReactNode;

export interface ScrollViewHandle {
  scrollToEnd?: (options?: { animated?: boolean }) => void;
}

export interface ScrollViewProps {
  ref?: { current: ScrollViewHandle | null };
  onContentSizeChange?: (width: number, height: number) => void;
  style?: StyleValue;
  contentContainerStyle?: StyleValue;
  horizontal?: boolean;
  showsHorizontalScrollIndicator?: boolean;
  keyboardShouldPersistTaps?: "always" | "never" | "handled";
  automaticallyAdjustKeyboardInsets?: boolean;
  children?: ReactNode;
}

export function ScrollView(props: ScrollViewProps): ReactNode;

export interface TextInputProps {
  style?: StyleValue;
  value?: string;
  onChangeText?: (text: string) => void;
  placeholder?: string;
  placeholderTextColor?: string;
  multiline?: boolean;
  editable?: boolean;
  numberOfLines?: number;
  accessibilityLabel?: string;
}

export function TextInput(props: TextInputProps): ReactNode;

export interface PressableProps {
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleValue;
  accessibilityRole?: string;
  accessibilityLabel?: string;
  accessibilityState?: { selected?: boolean; disabled?: boolean; busy?: boolean };
  children?: ReactNode;
}

export function Pressable(props: PressableProps): ReactNode;

export const StyleSheet: {
  create<Styles extends Record<string, Record<string, unknown>>>(
    styles: Styles,
  ): Styles;
  hairlineWidth: number;
};

export interface NativeColors {
  bg: string;
  sidebar: string;
  surface: string;
  surfaceRaised: string;
  surfacePressed: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  textPlaceholder: string;
  success: string;
  error: string;
  warning: string;
  warningForeground: string;
  separator: string;
  separatorStrong: string;
  accent: string;
  accentForeground: string;
  accentContainer: string;
  accentContainerForeground: string;
  accentMuted: string;
  accentPressed: string;
}

export function useThemeColors(): {
  colors: NativeColors;
  isDark: boolean;
};

export function openExternalUrl(
  url: string,
  colors: { accent: string; surface: string },
): Promise<boolean>;

export interface ButtonProps {
  children?: ReactNode;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "warning";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleValue;
  accessibilityLabel?: string;
  testID?: string;
}

export function Button(props: ButtonProps): ReactNode;

export interface SelectOption<Value extends string = string> {
  value: Value;
  label: string;
}

export interface SelectProps<Value extends string = string> {
  label?: string;
  value: Value;
  options: SelectOption<Value>[];
  onChange: (value: Value) => void;
  placeholder?: string;
  style?: StyleValue;
  disabled?: boolean;
}

export function Select<Value extends string = string>(
  props: SelectProps<Value>,
): ReactNode;

export interface InputProps {
  label?: string;
  value?: string;
  onChangeText?: (text: string) => void;
  placeholder?: string;
  editable?: boolean;
  multiline?: boolean;
  containerStyle?: StyleValue;
  size?: "sm" | "md" | "lg";
  accessibilityLabel?: string;
}

export function Input(props: InputProps): ReactNode;

export interface ProgressBarProps {
  value: number;
  accessibilityLabel: string;
  tone?: "accent" | "neutral";
  thickness?: "regular" | "hairline";
}

export function ProgressBar(props: ProgressBarProps): ReactNode;

export interface SegmentedControlProps<Value extends string> {
  segments: Array<{ value: Value; label: string }>;
  value: Value;
  onChange: (value: Value) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

export function SegmentedControl<Value extends string>(
  props: SegmentedControlProps<Value>,
): ReactNode;

export interface CapsuleContentViewportProps {
  children: ReactNode;
  enabled?: boolean;
  backgroundColor?: string;
  style?: StyleValue;
}

export function CapsuleContentViewport(
  props: CapsuleContentViewportProps,
): ReactNode;

export const spacing: {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  "2xl": number;
};

export const typography: {
  body: Record<string, unknown>;
  bodyMedium: Record<string, unknown>;
  bodySemibold: Record<string, unknown>;
  caption: Record<string, unknown>;
  captionMedium: Record<string, unknown>;
  footnote: Record<string, unknown>;
};
