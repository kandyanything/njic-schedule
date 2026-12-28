// TEMPORARY TEST, not part of the site. Five polite requests (10.5 s apart, the
// pace DigitalSports' robots.txt asks for) to ONE school, to see what its
// firewall does with a reader that says who it is, next to the old browser name.
const HONEST = 'Mozilla/5.0 (compatible; AthlitiqBot/1.0; +https://athlitiq.com)';
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const origin = 'https://boundbrookathletics.digitalsports.com';
const entityId = '2545';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const start = Math.floor(Date.UTC(2026, 11, 1) / 1000), end = Math.floor(Date.UTC(2026, 11, 31, 23, 59, 59) / 1000);

async function show(label, url, init) {
    const t = Date.now();
    try {
        const res = await fetch(url, { redirect: 'manual', ...init });
        const body = await res.text();
        const h = k => res.headers.get(k) || '';
        const text = body.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        let extra = '';
        if (/entityId:\s*'(\d+)'/.test(body)) extra = `; REAL PAGE (entityId ${body.match(/entityId:\s*'(\d+)'/)[1]})`;
        try { const j = JSON.parse(body); if (Array.isArray(j)) extra = `; JSON with ${j.length} rows`; } catch {}
        console.log(`${label}: status ${res.status}; server "${h('server')}"; cf-mitigated "${h('cf-mitigated')}"; cf-ray "${h('cf-ray')}"; type "${h('content-type')}"; ${body.length} bytes; ${Date.now() - t} ms${extra}; starts: ${text.slice(0, 110)}`);
    } catch (e) { console.log(`${label}: ERROR ${e.message}`); }
}
const post = ua => ({
    method: 'POST',
    headers: { 'User-Agent': ua, 'X-Requested-With': 'XMLHttpRequest', 'Referer': `${origin}/pages/schedule/schedule.php`, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    body: new URLSearchParams({ entityId, entityType: '3', start: String(start), end: String(end) }).toString(),
});
(async () => {
    try { console.log('runner address: ' + await (await fetch('https://api.ipify.org')).text()); } catch { console.log('runner address: unknown'); }
    console.log('time: ' + new Date().toISOString());
    await show('1 robots.txt, named reader      ', `${origin}/robots.txt`, { headers: { 'User-Agent': HONEST } });
    await sleep(10500);
    await show('2 schedule page, named reader   ', `${origin}/pages/schedule/schedule.php`, { headers: { 'User-Agent': HONEST } });
    await sleep(10500);
    await show('3 month of games, named reader  ', `${origin}/pages/schedule/schedule-json.php`, post(HONEST));
    await sleep(10500);
    await show('4 schedule page, old browser name', `${origin}/pages/schedule/schedule.php`, { headers: { 'User-Agent': CHROME } });
    await sleep(10500);
    await show('5 month of games, old browser name', `${origin}/pages/schedule/schedule-json.php`, post(CHROME));
})();
