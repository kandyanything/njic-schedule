// DigitalSports, read slowly and remembered.
//
// The schedule rebuild runs up to 16 times a day and used to re-download the
// whole school year from every DigitalSports school each time, about one
// request a second. On Dec 21 2026 DigitalSports started refusing it (403).
//
// So now:
//   - one pass a day per conference, each conference at its own time of day
//   - ten seconds between requests, which is what their robots.txt asks for
//   - this month and next month for every school daily; later months take turns
//   - no retries, and three failures in a row end the pass until tomorrow
//
// Whatever was read last is kept in scripts/ds-cache.json, and every rebuild in
// between answers from there. A school that cannot be read keeps the games it
// had rather than disappearing from the calendar.

const fs = require('fs');
const path = require('path');
const ds = require('./digitalsports');

const CACHE = path.join(__dirname, '..', 'ds-cache.json');
const GAP_MS = Number(process.env.DS_GAP_MS || 10000);
const MAX_REQUESTS = 120;       // about 20 minutes, well inside the job's hour
const GIVE_UP_AFTER = 3;        // failures in a row
const HOUR = 36e5;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const monthOf = d => d.toISOString().slice(0, 7);
const pad = s => String(s).replace(/-(\d)(?!\d)/g, '-0$1');

function load() {
    let c = {};
    // An unreadable cache must stop the build: carrying on would publish a
    // calendar with every DigitalSports school missing.
    if (fs.existsSync(CACHE)) c = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
    return { lastPass: '', lastResult: '', ...c, schools: c.schools || {} };
}

// One line per school and month, so a daily commit only carries what changed.
function save(c) {
    const { schools, ...head } = c;
    const rows = Object.entries(schools).map(([name, s]) => {
        const { months, ...rest } = s;
        const ms = Object.keys(months).sort().map(m => `   ${JSON.stringify(m)}: ${JSON.stringify(months[m])}`);
        return ` ${JSON.stringify(name)}: ${JSON.stringify({ ...rest }).replace(/}$/, Object.keys(rest).length ? ',' : '')} "months": {\n${ms.join(',\n')}\n }}`;
    });
    fs.writeFileSync(CACHE, `${JSON.stringify(head).replace(/}$/, ',')}\n"schools": {\n${rows.join(',\n')}\n}}\n`);
}

function due(c, now, hourUTC) {
    if (process.env.DS_NOW === '1') return true;
    const hours = (now - (Date.parse(c.lastPass) || 0)) / HOUR;
    if (hours < 20) return false;
    if (hours > 44) return true;                               // missed its slot
    return (now.getUTCHours() - hourUTC + 24) % 24 < 4;
}

function plan(c, schools, months, now) {
    const cur = monthOf(now);
    const next = monthOf(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)));
    const near = [], far = [];
    for (const school of schools) {
        const have = (c.schools[school.name] || { months: {} }).months;
        for (const m of months) {
            const task = { school, m, last: (have[m] && have[m].tried) || '' };
            if (m === cur || m === next) near.push(task);
            else if (m > next || !have[m]) far.push(task);     // the past only if never read
        }
    }
    const oldest = (a, b) => a.last.localeCompare(b.last) || a.m.localeCompare(b.m);   // then nearest month first
    return [...near.sort(oldest), ...far.sort(oldest)];
}

async function pass(c, schools, months, now) {
    let sent = 0, failed = 0, read = 0, why = '';
    const turn = async () => { if (sent) await sleep(GAP_MS); sent++; };

    for (const { school, m } of plan(c, schools, months, now)) {
        if (sent >= MAX_REQUESTS || failed >= GIVE_UP_AFTER) break;
        const s = c.schools[school.name] = c.schools[school.name] || { months: {} };
        const old = s.months[m] || { at: '', games: [] };
        const stamp = new Date().toISOString();
        try {
            if (!s.entityId) { await turn(); Object.assign(s, await ds.discoverEntity(new URL(school.url).origin)); }
            await turn();
            const games = await ds.fetchSchool(school, `${m}-01`, `${m}-28`, { pauseMs: 0, entity: s });
            // A month that had games and suddenly has none is far more likely a
            // bad answer than a cancelled season. Believe it the third time.
            if (!games.length && old.games.length > 4 && (old.empties || 0) < 2) {
                s.months[m] = { ...old, tried: stamp, empties: (old.empties || 0) + 1 };
            } else {
                s.months[m] = { at: stamp, tried: stamp, games: games.map(({ school: _s, source: _d, ...g }) => g) };
            }
            failed = 0; read++;
        } catch (err) {
            failed++; why = err.message;
            s.months[m] = { ...old, tried: stamp };
            console.log(`  DigitalSports: ${school.name} ${m}: ${err.message}`);
        }
    }
    c.lastPass = new Date().toISOString();
    c.lastResult = failed >= GIVE_UP_AFTER ? `stopped after ${GIVE_UP_AFTER} failures in a row: ${why}` : 'ok';
    console.log(`  DigitalSports: ${sent} requests, ${read} school-months read, ${c.lastResult}`);
}

// others: the games already read from the other sources in this build, and
// failedOthers: the schools those sources could not read.
async function collect(schools, startDate, endDate, { hourUTC, others = [], failedOthers = new Set() }) {
    const now = new Date();
    const from = pad(startDate), to = pad(endDate);
    const months = ds.monthsBetween(startDate, endDate).map(x => x[2]);
    const c = load();

    if (due(c, now, hourUTC)) { await pass(c, schools, months, now); save(c); }
    else console.log(`  DigitalSports: using what was read ${c.lastPass} - next pass is not due yet`);

    const own = [], borrowed = [], report = [];
    for (const school of schools) {
        const s = c.schools[school.name] || { months: {} };
        let n = 0;
        for (const m of Object.values(s.months)) {
            for (const g of m.games) {
                if (g.date < from || g.date > to) continue;
                n++;
                (g.owner ? borrowed : own).push({ ...g, school: school.name, source: 'digitalsports' });
            }
        }
        const cur = s.months[monthOf(now)];
        report.push({ school: school.name, source: 'digitalsports', games: n, ok: n > 0, asOf: (cur && cur.at) || '' });
        console.log(`  ${String(n).padStart(4)} games  ${school.name} (as of ${((cur && cur.at) || 'never').slice(0, 10)})`);
    }

    // The cache was started from the published calendar, where a game between
    // two members is stored once, under one of them. The other school's copy is
    // "borrowed": it follows the owner's listing, so a game the owner moves or
    // drops cannot linger here. Each school's own first read replaces these.
    const byId = new Map([...others, ...own].map(g => [g.id, g]));
    const dsNames = new Set(schools.map(s => s.name));
    const kept = [];
    for (const { owner, ...g } of borrowed) {
        const now_ = byId.get(g.id);
        if (now_) kept.push({ ...now_, school: g.school });
        else if (!dsNames.has(owner) && failedOthers.has(owner)) kept.push(g);
    }
    return { events: [...own, ...kept], report };
}

module.exports = { collect, load, save, due, plan, CACHE };
