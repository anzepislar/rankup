// Browsers have no photo library access, so "save" downloads the image instead.

const FILE_NAME = 'rankup.png';

function download(uri: string): void {
  const link = document.createElement('a');
  link.href = uri;
  link.download = FILE_NAME;
  link.click();
}

export async function saveImage(uri: string): Promise<string> {
  download(uri);
  return 'Image downloaded';
}

// Synchronous on purpose: any await before navigator.share() can use up the tap's permission (Safari).
function dataUriToFile(uri: string): File {
  const bytes = atob(uri.slice(uri.indexOf(',') + 1));
  const array = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    array[i] = bytes.charCodeAt(i);
  }
  return new File([array], FILE_NAME, { type: 'image/png' });
}

export async function shareImage(uri: string): Promise<string | null> {
  const file = dataUriToFile(uri);

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return null;
    } catch (error) {
      // The user closed the share sheet.
      if (error instanceof DOMException && error.name === 'AbortError') {
        return null;
      }
      // Anything else (e.g. Safari's NotAllowedError when rendering the card took too long
      // after the tap) falls through to a download.
    }
  }

  download(uri);
  return 'Image downloaded';
}
