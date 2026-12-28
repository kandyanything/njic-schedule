// TEMPORARY TEST, not part of the site. Seven requests, 10.5 s apart (the pace
// DigitalSports' robots.txt asks for): does the firewall accept each
// conference site's own reader name? Reads nothing into the site.
const ua = (name, site) => `Mozilla/5.0 (compatible; ${name}-ScheduleBot/1.0; +https://${site})`;
const tests = [
    ['NJAC',                  'nwjerseyac.org',          'https://chathamathletics.digitalsports.com'],
    ['UnionCountyConference', 'uccathletics.com',        'https://60720.digitalsports.com'],
    ['SuperEssexConference',  'secconferencenj.com',     'https://bogotabuccaneerssathletics.digitalsports.com'],
    ['BigNorthConference',    'bignorthconference.com',  'https://267731.digitalsports.com'],
    ['SkylandConference',     'skylandconference.com',   'https://boundbrookathletics.digitalsports.com'],
    ['NJIC',                  'njicschedules.com',       'https://henrybectonwildcatsathletics.digitalsports.com'],
];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function show(label, url, init) {
    try {
        const res = await fetch(url, { redirect: 'manual', ...init });
        const body = await res.text();
        const h = k => res.headers.get(k) || '';
        let what = /entityId:\s*'(\d+)'/.test(body) ? `REAL PAGE (entityId ${body.match(/entityId:\s*'(\d+)'/)[1]})` : body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
        try { const j = JSON.parse(body); if (Array.isArray(j)) what = `JSON with ${j.length} rows`; } catch {}
        console.log(`RESULT ${label}: status ${res.status}; cf-mitigated "${h('cf-mitigated')}"; ${what}`);
    } catch (e) { console.log(`RESULT ${label}: ERROR ${e.message}`); }
}
(async () => {
    console.log('time: ' + new Date().toISOString());
    for (const [name, site, origin] of tests) {
        await show(`${ua(name, site)}`, `${origin}/pages/schedule/schedule.php`, { headers: { 'User-Agent': ua(name, site) } });
        await sleep(10500);
    }
    const origin = 'https://boundbrookathletics.digitalsports.com', U = ua('SkylandConference', 'skylandconference.com');
    await show(`month of games as ${U}`, `${origin}/pages/schedule/schedule-json.php`, {
        method: 'POST',
        headers: { 'User-Agent': U, 'X-Requested-With': 'XMLHttpRequest', 'Referer': `${origin}/pages/schedule/schedule.php`, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
        body: new URLSearchParams({ entityId: '2545', entityType: '3', start: String(Math.floor(Date.UTC(2027, 0, 1) / 1000)), end: String(Math.floor(Date.UTC(2027, 0, 31, 23, 59, 59) / 1000)) }).toString(),
    });
})();
