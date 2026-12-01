import { vehicleHue, type LaunchSummary } from "@starglobe/data";
import { StyleSheet, Text, View } from "react-native";
import { latLonToVec } from "./math";

export function FallbackGlobe({ launches, height }: { launches: LaunchSummary[]; height: number }) {
  const size = Math.min(height - 28, 280);
  return (
    <View style={[styles.stage, { height }]}>
      <View style={[styles.disc, { width: size, height: size, borderRadius: size / 2 }]}>
        {launches.map((launch) => {
          const point = project(launch.pad.latitude, launch.pad.longitude, size);
          if (!point) return null;
          const hot = vehicleHue(launch.vehicle.family) === "red";
          return <View key={launch.id} style={[styles.dot, hot ? styles.red : styles.cyan, { left: point.left, top: point.top }]} />;
        })}
      </View>
      <Text style={styles.note}>Flat preview. The 3D globe needs WebGL on this device.</Text>
    </View>
  );
}

function project(lat: number, lon: number, size: number) {
  const point = latLonToVec(lat, lon + 80, 1);
  if (point.z < 0.02) return null;
  const radius = size * 0.42;
  return { left: size / 2 + point.x * radius - 5, top: size / 2 - point.y * radius - 5 };
}

const styles = StyleSheet.create({
  stage: { alignItems: "center", justifyContent: "center", backgroundColor: "#03060c", borderRadius: 18, borderWidth: 1, borderColor: "#16485a" },
  disc: { borderWidth: 2, borderColor: "#7ef0ff", backgroundColor: "#07131c" },
  dot: { position: "absolute", width: 10, height: 10, borderRadius: 5 },
  cyan: { backgroundColor: "#7ef0ff" },
  red: { backgroundColor: "#ff3355" },
  note: { position: "absolute", bottom: 10, color: "#93b0c4", fontSize: 11, paddingHorizontal: 12, textAlign: "center" },
});
