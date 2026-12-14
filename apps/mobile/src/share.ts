import { launchShareText, launchShareUrl, type LaunchSummary } from "@starglobe/data";
import { Platform, Share } from "react-native";

/** Native share sheet with the launch page link (its OG card shows the countdown). */
export async function shareLaunch(launch: LaunchSummary) {
  const url = launchShareUrl(launch);
  const text = launchShareText(launch);
  try {
    await Share.share(Platform.OS === "ios" ? { message: text, url } : { message: text + " " + url, title: launch.name });
  } catch {
    // Share sheet dismissed or unavailable.
  }
}
