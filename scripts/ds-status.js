// Turns the run red when DigitalSports has not been readable for a few days.
// By this point the site is already published with the last known games; this is
// only so that somebody notices.
const { load } = require('./sources/digitalsports-daily');
const MAX_DAYS = 3;
const c = load();
const month = new Date().toISOString().slice(0, 7);
const names = Object.keys(c.schools);
const old = names.filter(n => {
    const m = c.schools[n].months[month];
    return !m || (Date.now() - Date.parse(m.at || 0)) / 864e5 > MAX_DAYS;
});
console.log(`last DigitalSports pass ${c.lastPass || 'never'}: ${c.lastResult || 'none yet'}`);
if (old.length > names.length * 0.1) {
    console.log(`::error::${old.length} of ${names.length} DigitalSports schools have not been readable for over ${MAX_DAYS} days. The site is showing their last known games.`);
    process.exit(1);
}
console.log(`${names.length - old.length} of ${names.length} schools are current`);
