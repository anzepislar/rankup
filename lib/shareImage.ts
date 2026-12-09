import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';

// Web version: shareImage.web.ts

/** Saves a captured image to the photo library. Returns the message to show. */
export async function saveImage(uri: string): Promise<string> {
  const permission = await MediaLibrary.requestPermissionsAsync();

  if (!permission.granted) {
    return 'Permission denied';
  }

  await MediaLibrary.saveToLibraryAsync(uri);
  return 'Saved to Camera Roll';
}

/** Opens the share sheet. Returns a message to show, or null when there's nothing to say. */
export async function shareImage(uri: string): Promise<string | null> {
  if (!(await Sharing.isAvailableAsync())) {
    return 'Sharing is not available on this device';
  }

  await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
  return null;
}
