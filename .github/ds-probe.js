// TEMPORARY TEST, not part of the site. A dry run of the real reader for THREE
// schools under the named reader: nine requests, 10.5 s apart (the pace
// DigitalSports' robots.txt asks for). Reads nothing into the site, writes
// nothing. It reports how the live schedule differs from the saved one.
const path = require('path');
const HONEST = 'Mozilla/5.0 (compatible; AthlitiqBot/1.0; +https://athlitiq.com)';
const realFetch = global.fetch;
let sent = 0;
global.fetch = (url, init = {}) => { sent++; return realFetch(url, { ...init, headers: { ...(init.headers || {}), 'User-Agent': HONEST } }); };

const ds = require(path.join(process.cwd(), 'scripts/sources/digitalsports'));
const schools = require(path.join(process.cwd(), 'scripts/ds-schools.json')).slice(0, 3);
const cache = require(path.join(process.cwd(), 'scripts/ds-cache.json'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const FROM = '2026-12-28', TO = '2027-01-31';
const key = g => [g.date, g.time, g.sport, g.level, g.gender].join(' | ');
const line = g => `${g.date} ${g.timeLabel || 'no time'}  ${g.gender} ${g.level} ${g.sport} ${g.home === true ? 'vs' : g.home === false ? '@' : ''} ${g.opponent}`;

(async () => {
    console.log('time: ' + new Date().toISOString());
    for (const school of schools) {
        try {
            if (sent) await sleep(10500);
            const entity = await ds.discoverEntity(new URL(school.url).origin);
            await sleep(10500);
            const live = (await ds.fetchSchool(school, '2026-12-01', '2027-01-31', { pauseMs: 10500, entity }))
                .filter(g => g.date >= FROM && g.date <= TO);
            const saved = Object.values((cache.schools[school.name] || { months: {} }).months)
                .flatMap(m => m.games).filter(g => g.date >= FROM && g.date <= TO);
            const liveKeys = new Set(live.map(key)), savedKeys = new Set(saved.map(key));
            const added = live.filter(g => !savedKeys.has(key(g))), gone = saved.filter(g => !liveKeys.has(key(g)));
            console.log(`RESULT ${school.name}: read OK (entity ${entity.entityId}); ${FROM}..${TO}: live ${live.length} games, saved ${saved.length}; on DigitalSports but not on our site ${added.length}; on our site but no longer on DigitalSports ${gone.length}`);
            added.slice(0, 4).forEach(g => console.log(`    + ${line(g)}`));
            gone.slice(0, 4).forEach(g => console.log(`    - ${line(g)}`));
        } catch (e) { console.log(`RESULT ${school.name}: FAILED ${e.message}`); }
    }
    console.log(`requests sent: ${sent}`);
})();
