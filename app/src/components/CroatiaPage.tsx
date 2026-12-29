// Loaded on demand (Requirement 12.5).
import { useMemo, useState } from 'react';
import type { Warning } from '../../../shared/types.ts';
import { addDays, zagrebDate } from '../../../shared/zagreb-time.ts';
import { levelsByArea, warningsOn } from '../lib/forecast.ts';
import { dayLong, windowLabel } from '../lib/format.ts';
import { useLocations } from '../lib/locations.ts';
import { LEVEL } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui, updateUi } from '../state/ui.ts';
import { weather } from '../state/weather.ts';
import { CountyMap } from './CountyMap.tsx';
import { Back } from './glyphs.tsx';
import { Credit } from './LocationView.tsx';

const RADAR = 'https://vrijeme.hr/anim_kompozit.gif';

export default function CroatiaPage() {
  const u = useStore(ui);
  const w = useStore(weather);
  const now = useStore(clock);
  const s = useStore(settings);
  const locations = useLocations();
  const [radarFailed, setRadarFailed] = useState(false);
  // Reload the radar each time the page opens, so the animation is current
  const [radarKey] = useState(() => Math.floor(Date.now() / 300_000));

  const today = zagrebDate(now);
  const dates = [today, addDays(today, 1), addDays(today, 2)];
  const date = dates[u.croatiaDay] ?? today;
  const county = u.croatiaCounty;

  const countyNames = useMemo(() => {
    const names: Record<string, string> = {};
    for (const l of locations ?? []) names[l.area] = l.county;
    return names;
  }, [locations]);

  const { levels, list } = useMemo(() => {
    const all = warningsOn(w.warnings ?? [], date, now);
    return {
      levels: levelsByArea(w.warnings ?? [], date, now),
      list: (county ? all.filter(x => x.area === county) : all).sort((a, b) => b.level - a.level || a.onset - b.onset),
    };
  }, [w.warnings, date, now, county]);

  const pick = (emma: string) => updateUi({ croatiaCounty: county === emma ? null : emma });

  return (
    <section className={`croatia-page${isOpen(u, 'croatia') ? ' open' : ''}`} aria-label="Croatia">
      <div className="cro-head">
        <button type="button" className="back" onClick={() => closeLayers('croatia')}>
          <Back />
          {isOpen(u, 'locations') ? 'Locations' : 'Back'}
        </button>
        <h2>Croatia</h2>
      </div>
      <div className="cro-body">
        <div className="panel">
          <h3>
            <span>Precipitation radar</span>
            <span>DHMZ</span>
          </h3>
          {radarFailed ? (
            <div className="radar radar-off">Radar is unavailable right now.</div>
          ) : (
            <img
              className="radar"
              src={`${RADAR}?t=${radarKey}`}
              width={720}
              height={751}
              alt="Animated precipitation radar composite for Croatia"
              onError={() => setRadarFailed(true)}
            />
          )}
        </div>
        <div className="panel map">
          <h3>
            <span>Weather warnings</span>
            <span>DHMZ</span>
          </h3>
          <div className="seg" role="tablist">
            {dates.map((d, i) => (
              <button
                type="button"
                role="tab"
                key={d}
                aria-selected={i === u.croatiaDay}
                className={i === u.croatiaDay ? 'on' : ''}
                onClick={() => updateUi({ croatiaDay: i })}
              >
                {dayLong(d, today)}
              </button>
            ))}
          </div>
          <CountyMap levels={levels} selected={county} onSelect={pick} />
          <div className="legend">
            {([1, 2, 3, 4] as const).map(l => (
              <span key={l}>
                <i style={{ background: LEVEL[l].colour }} />
                {LEVEL[l].name}
              </span>
            ))}
          </div>
          <div className="wlist">
            {county && (
              <div className="witem first">
                <b>{countyNames[county] ?? county}</b>
                <button type="button" className="textbtn small" onClick={() => updateUi({ croatiaCounty: null })}>
                  Show all
                </button>
              </div>
            )}
            {list.length ? (
              list.map(x => (
                <WarningItem
                  key={`${x.area}${x.type}${x.onset}${x.level}`}
                  w={x}
                  name={countyNames[x.area]}
                  now={now}
                  today={date}
                  clock={s.clock}
                  onPick={pick}
                />
              ))
            ) : (
              <div className="witem">
                <i style={{ background: LEVEL[1].colour }} />
                <div>No warnings{county ? ' for this county' : ''}</div>
              </div>
            )}
          </div>
        </div>
        <Credit className="on-light" />
      </div>
    </section>
  );
}

interface ItemProps {
  w: Warning;
  name: string | undefined;
  now: number;
  today: string;
  clock: '24' | '12';
  onPick: (emma: string) => void;
}

function WarningItem({ w, name, now, today, clock, onPick }: ItemProps) {
  return (
    <button type="button" className="witem" onClick={() => onPick(w.area)}>
      <i style={{ background: LEVEL[w.level].colour }} />
      <span>
        <b>
          {LEVEL[w.level].name} · {w.type}
        </b>
        <small>
          {name ?? w.area} · {windowLabel(w.onset, w.expires, now, clock, today)}
        </small>
      </span>
    </button>
  );
}
