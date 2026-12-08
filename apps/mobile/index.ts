/* eslint-disable @typescript-eslint/no-require-imports */
// Tiny entry module. It must run before anything else is evaluated, so the app and
// every dependency are loaded with require() after the safety nets are installed.
type Scope = {
  process?: { env?: Record<string, string | undefined>; emitWarning?: (...args: unknown[]) => void };
  ErrorUtils?: { setGlobalHandler?: (handler: (error: unknown, isFatal?: boolean) => void) => void };
  __sgErrors?: { message: string; stack: string; fatal: boolean; at: string }[];
  __sgListeners?: (() => void)[];
};
const scope = globalThis as unknown as Scope;

// three@0.187's CommonJS build calls process.emitWarning() when it loads. Hermes has no
// such function, which crashed startup with "undefined is not a function".
if (!scope.process) scope.process = { env: {} };
if (typeof scope.process.emitWarning !== "function") scope.process.emitWarning = () => undefined;

scope.__sgErrors = scope.__sgErrors ?? [];
scope.__sgListeners = scope.__sgListeners ?? [];

function describe(error: unknown) {
  if (error instanceof Error) return { message: `${error.name}: ${error.message}`, stack: String(error.stack ?? "(no stack)") };
  try {
    return { message: String(error), stack: JSON.stringify(error) ?? "(no stack)" };
  } catch {
    return { message: "Unknown error", stack: "(no stack)" };
  }
}

function record(error: unknown, fatal: boolean) {
  const { message, stack } = describe(error);
  scope.__sgErrors?.push({ message, stack, fatal, at: new Date().toISOString() });
  scope.__sgListeners?.forEach((listener) => {
    try {
      listener();
    } catch {
      // ignore listener failures
    }
  });
}

try {
  scope.ErrorUtils?.setGlobalHandler?.((error, isFatal) => record(error, Boolean(isFatal)));
} catch {
  // keep going without the handler
}

try {
  require("./boot");
} catch (error) {
  // The app failed while loading: show the error on screen instead of Expo Go's generic screen.
  record(error, true);
  const React = require("react") as typeof import("react");
  const { AppRegistry } = require("react-native") as typeof import("react-native");
  const { ErrorScreen } = require("./src/error-screen") as typeof import("./src/error-screen");
  AppRegistry.registerComponent("main", () => () => React.createElement(ErrorScreen, { startup: true }));
}
