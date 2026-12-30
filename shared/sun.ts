// Sunrise and sunset from coordinates (NOAA solar calculator formulas, well within a minute).
const RAD = Math.PI / 180;
const sin = (deg: number) => Math.sin(deg * RAD);
const cos = (deg: number) => Math.cos(deg * RAD);

export interface SunTimes {
  /** UTC epoch s, null when the sun does not rise or set that day */
  rise: number | null;
  set: number | null;
}

/** Sunrise and sunset on `date` (e.g. "2026-12-30") at lat/lon east. Valid near Europe, where both fall on the same UTC date. */
export function sunTimes(date: string, lat: number, lon: number): SunTimes {
  const [y = 1970, m = 1, d = 1] = date.split('-').map(Number);
  const midnight = Date.UTC(y, m - 1, d) / 1000;
  // Julian century at the approximate solar noon
  const jd = 2440587.5 + midnight / 86400 + 0.5 - lon / 360;
  const jc = (jd - 2451545) / 36525;
  const l0 = (280.46646 + jc * (36000.76983 + jc * 0.0003032)) % 360;
  const ma = 357.52911 + jc * (35999.05029 - 0.0001537 * jc);
  const e = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);
  const centre =
    sin(ma) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) +
    sin(2 * ma) * (0.019993 - 0.000101 * jc) +
    sin(3 * ma) * 0.000289;
  const omega = 125.04 - 1934.136 * jc;
  const lambda = l0 + centre - 0.00569 - 0.00478 * sin(omega);
  const eps0 = 23 + (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * cos(omega);
  const dec = Math.asin(sin(eps) * sin(lambda)) / RAD;
  const yy = Math.tan((eps / 2) * RAD) ** 2;
  const eqTime =
    (4 / RAD) *
    (yy * sin(2 * l0) -
      2 * e * sin(ma) +
      4 * e * yy * sin(ma) * cos(2 * l0) -
      0.5 * yy * yy * sin(4 * l0) -
      1.25 * e * e * sin(2 * ma));
  // 90.833°: the sun's upper limb on the horizon, with refraction
  const cosH = cos(90.833) / (cos(lat) * cos(dec)) - Math.tan(lat * RAD) * Math.tan(dec * RAD);
  if (cosH < -1 || cosH > 1) return { rise: null, set: null };
  const ha = Math.acos(cosH) / RAD;
  const noon = 720 - 4 * lon - eqTime;
  return { rise: Math.round(midnight + (noon - 4 * ha) * 60), set: Math.round(midnight + (noon + 4 * ha) * 60) };
}
