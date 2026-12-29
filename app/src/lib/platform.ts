// Konsta UI theme: Material Design on Android, iOS everywhere else
export type Platform = 'ios' | 'material';

function detect(): Platform {
  if (typeof navigator === 'undefined') return 'ios';
  // Dev only: ?theme=material previews the Android look on a desktop browser
  const forced = import.meta.env.DEV ? new URLSearchParams(location.search).get('theme') : null;
  if (forced === 'ios' || forced === 'material') return forced;
  return /android/i.test(navigator.userAgent) ? 'material' : 'ios';
}

export const platform: Platform = detect();
