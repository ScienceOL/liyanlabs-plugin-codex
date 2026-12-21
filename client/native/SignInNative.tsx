import {
  Button,
  StyleSheet,
  Text,
  View,
  openExternalUrl,
  spacing,
  typography,
  useThemeColors,
} from "@liyanlabs/plugin-ui";
import type { CodexWorkspaceModel } from "../shared/hooks";
import type { CodexLabels } from "../shared/translations";

interface SignInNativeProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
}

export function SignInNative({ model, copy }: SignInNativeProps) {
  const { colors } = useThemeColors();
  const loginState = model.loginState;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surfaceRaised, borderColor: colors.separator },
      ]}
    >
      <Text style={[typography.bodySemibold, { color: colors.text }]}>
        {copy.signInSection}
      </Text>
      <View style={styles.rowWrap}>
        <Button
          size="sm"
          variant="secondary"
          fullWidth={false}
          disabled={!model.available || loginState?.state === "pending"}
          onPress={() => void model.startLogin("device_code")}
        >
          {copy.signInDevice}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          fullWidth={false}
          disabled={!model.available || loginState?.state === "pending"}
          onPress={() => void model.startLogin("browser_pkce")}
        >
          {copy.signInBrowser}
        </Button>
      </View>
      {loginState ? (
        <View style={styles.smallGap}>
          <Text style={[typography.caption, { color: colors.text }]}>
            {loginState.state === "pending"
              ? copy.loginPending
              : loginState.state === "completed"
                ? copy.loginCompleted
                : loginState.state === "cancelled"
                  ? copy.loginCancelled
                  : loginState.error || copy.loginFailed}
          </Text>
          {loginState.userCode ? (
            <Text
              selectable
              style={[styles.deviceCode, { color: colors.accent }]}
            >
              {loginState.userCode}
            </Text>
          ) : null}
          {loginState.verificationUrl ? (
            <Button
              size="sm"
              variant="primary"
              fullWidth={false}
              onPress={() =>
                void openExternalUrl(loginState.verificationUrl!, {
                  accent: colors.accent,
                  surface: colors.surface,
                })
              }
            >
              {copy.openVerification}
            </Button>
          ) : null}
          {loginState.state === "pending" ? (
            <Button
              size="sm"
              variant="ghost"
              fullWidth={false}
              onPress={() => void model.cancelLogin()}
            >
              {copy.cancelSignIn}
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 10,
    padding: spacing.md,
    gap: spacing.sm,
  },
  smallGap: { gap: spacing.xs },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  deviceCode: {
    fontFamily: "monospace",
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: 3,
  },
});
