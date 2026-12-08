import { registerRootComponent } from "expo";
import { View } from "react-native";

import App from "./App";
import { ErrorBoundary, ErrorScreen } from "./src/error-screen";

function Root() {
  return (
    <View style={{ flex: 1, backgroundColor: "#03060c" }}>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
      <ErrorScreen />
    </View>
  );
}

registerRootComponent(Root);
