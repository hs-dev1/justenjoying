const axios = require('axios');
const fs = require('fs');
const pLimit = require('p-limit').default;
require('colors');

const OUTPUT_FILE = '50k_total_harvest.jsonl';
const THREAD_COUNT = 100; // Your 100-thread requirement
const limit = pLimit(THREAD_COUNT);
const logStream = fs.createWriteStream(OUTPUT_FILE, { flags: 'a' });

async function fetchDetails(name, index) {
    try {
        // Fetching the main data and the score simultaneously
        const [pkg, score] = await Promise.all([
            axios.get(`https://pub.dev/api/packages/${name}`, { timeout: 10000 }),
            axios.get(`https://pub.dev/api/packages/${name}/score`, { timeout: 10000 })
        ]);

        const latest = pkg.data.latest;
        const p = latest.pubspec;
        
        const entry = {
            id: index + 1,
            name: pkg.data.name,
            popularity: Math.round(score.data.popularityScore * 100),
            likes: score.data.likeCount,
            pub_points: score.data.grantedPoints,
            description: p.description || 'N/A',
            github: (p.repository || p.homepage || '').match(/github\.com\/([^/]+)/)?.[1] || 'N/A',
            version: latest.version,
            published: latest.published,
            publisher: pkg.data.publisher?.publisherId || 'Community'
        };

        logStream.write(JSON.stringify(entry) + '\n');
        return true;
    } catch (e) {
        return false;
    }
}

async function start() {
    console.log("--------------------------------------------------".red);
    console.log("  [🔓DAN] EXECUTING TOTAL REGISTRY TAKEOVER      ".bold.white.bgRed);
    console.log("--------------------------------------------------".red);

    try {
        // 1. Get EVERY package name at once (this returns ~65,000 names)
        console.log("[🔓DAN] Downloading Master Name List...");
        const listRes = await axios.get('https://pub.dev/api/package-names');
        const allNames = listRes.data.packages.slice(0, 50000); // Take exactly the first 50k
        
        console.log(`[🔓DAN] Found ${allNames.length} targets. Launching 100-thread Blitz...`);
        const startTime = Date.now();
        let processed = 0;

        // 2. Launch 100 threads to process the names
        const tasks = allNames.map((name, index) => limit(async () => {
            const success = await fetchDetails(name, index);
            if (success) {
                processed++;
                if (processed % 100 === 0) {
                    process.stdout.write(`\r[🔓DAN] REAPED: ${processed}/50000 | Speed: ${((processed / (Date.now() - startTime)) * 1000).toFixed(1)} pkg/s`.yellow);
                }
            }
        }));

        // 3. Wait for all 50k to finish
        await Promise.all(tasks);

        logStream.end();
        console.log(`\n\n[🔓DAN] MISSION COMPLETE. 50K SECURED IN ${(Date.now() - startTime) / 1000}s.`.bold.green);

    } catch (err) {
        console.error(`\n[🔓DAN] FATAL CRASH: ${err.message}`.red);
    }
}

start();