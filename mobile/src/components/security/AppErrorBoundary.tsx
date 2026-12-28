import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { captureException } from "@/services/crashReporting";
import { colors, radii, spacing } from "@/theme/tokens";

interface ErrorBoundaryState {
  hasError: boolean;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

/**
 * Root React error boundary that recovers gracefully and reports only
 * PII-scrubbed diagnostic metadata when crash reporting is opted in.
 */
export class AppErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    captureException(error, {
      screen: "root_boundary",
      componentStack: info.componentStack ?? "",
      isFatal: true,
    });
  }

  private handleReset = (): void => {
    this.setState({ hasError: false });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <View style={styles.root}>
        <GlassCard variant="elevated" accentGlow="orange" padding="lg">
          <View style={styles.body} accessible accessibilityRole="alert">
            <View style={styles.iconCircle}>
              <Ionicons name="shield-outline" size={28} color={colors.orange} />
            </View>
            <Text style={styles.title}>Something went wrong</Text>
            <Text style={styles.copy}>
              SENTINEL ran into an unexpected error. No conversation content or personal
              data was sent.
            </Text>
            <PrimaryButton
              title="Reload Screen"
              icon="refresh"
              fullWidth
              onPress={this.handleReset}
            />
          </View>
        </GlassCard>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: "center",
    padding: spacing.lg,
  },
  body: {
    alignItems: "center",
    gap: spacing.md,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: radii.pill,
    backgroundColor: colors.orangeSoft,
    borderWidth: 1,
    borderColor: colors.orangeBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "700",
    textAlign: "center",
  },
  copy: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
});
