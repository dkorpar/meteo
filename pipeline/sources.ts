export type SourceKey = '7d' | 'cap0' | 'cap1' | 'cap2' | 'obs';

export interface Source {
  key: SourceKey;
  url: string;
  /** Without it (and without a stored copy) the run fails and nothing is deployed */
  required: boolean;
}

export const SOURCES: Source[] = [
  { key: '7d', url: 'https://meteo.hr/7d_graf_i_simboli.xml', required: true },
  { key: 'cap0', url: 'https://meteo.hr/upozorenja/cap_hr_today.xml', required: false },
  { key: 'cap1', url: 'https://meteo.hr/upozorenja/cap_hr_tomorrow.xml', required: false },
  { key: 'cap2', url: 'https://meteo.hr/upozorenja/cap_hr_day_after_tomorrow.xml', required: false },
  { key: 'obs', url: 'https://vrijeme.hr/hrvatska_n.xml', required: false },
];

const repo = process.env.GITHUB_REPOSITORY;
export const USER_AGENT = `meteo-pwa/0.1 (+${repo ? `https://github.com/${repo}` : 'local development'})`;
