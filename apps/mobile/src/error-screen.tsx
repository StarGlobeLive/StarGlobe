import { Component, useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

type Entry = { message: string; stack: string; fatal: boolean; at: string };
type Scope = { __sgErrors?: Entry[]; __sgListeners?: (() => void)[] };
const scope = globalThis as unknown as Scope;

function useErrors() {
  const [errors, setErrors] = useState<Entry[]>(() => [...(scope.__sgErrors ?? [])]);
  useEffect(() => {
    const listener = () => setErrors([...(scope.__sgErrors ?? [])]);
    scope.__sgListeners?.push(listener);
    listener();
    return () => {
      const list = scope.__sgListeners;
      const index = list ? list.indexOf(listener) : -1;
      if (list && index >= 0) list.splice(index, 1);
    };
  }, []);
  return errors;
}

export function recordError(error: unknown, fatal = true) {
  const e = error instanceof Error ? error : new Error(String(error));
  scope.__sgErrors?.push({ message: `${e.name}: ${e.message}`, stack: String(e.stack ?? "(no stack)"), fatal, at: new Date().toISOString() });
  scope.__sgListeners?.forEach((listener) => listener());
}

/** Plain React Native view only: it must work even when everything else is broken. */
export function ErrorScreen({ startup }: { startup?: boolean }) {
  const errors = useErrors();
  const [dismissed, setDismissed] = useState(0);
  if (errors.length === 0 || (!startup && dismissed >= errors.length)) return null;
  const overlay = !startup;
  return (
    <View
      style={{
        position: overlay ? "absolute" : "relative",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        flex: 1,
        backgroundColor: "#200608",
        paddingTop: 56,
        paddingHorizontal: 14,
        zIndex: 9999,
      }}
    >
      <Text style={{ color: "#ff9a9a", fontSize: 16, fontWeight: "700" }}>StarGlobe hit an error ({errors.length})</Text>
      <Text style={{ color: "#ffd2d2", fontSize: 12, marginBottom: 8 }}>Send a screenshot of this screen. It shows the full message and stack.</Text>
      {overlay ? (
        <Pressable onPress={() => setDismissed(errors.length)} style={{ alignSelf: "flex-start", padding: 8, backgroundColor: "#4a1216", borderRadius: 6, marginBottom: 8 }}>
          <Text style={{ color: "#fff", fontSize: 13 }}>Dismiss</Text>
        </Pressable>
      ) : null}
      <ScrollView>
        {errors.map((entry, index) => (
          <View key={`${entry.at}-${index}`} style={{ marginBottom: 14 }}>
            <Text selectable style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}>
              {index + 1}. {entry.fatal ? "[fatal] " : ""}
              {entry.message}
            </Text>
            <Text selectable style={{ color: "#ffb4b4", fontSize: 10, fontFamily: "Menlo" }}>
              {entry.stack}
            </Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    recordError(error, true);
  }
  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}
