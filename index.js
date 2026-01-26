const axios = require('axios');
const fs = require('fs');
const pLimit = require('p-limit').default;
require('colors');

const OUTPUT_FILE_1 = 'harvest_part1.json';
const OUTPUT_FILE_2 = 'harvest_part2.json';
const THREAD_COUNT = 100; // Your 100-thread requirement
const limit = pLimit(THREAD_COUNT);
const allEntries = []; // Store all entries in memory

async function fetchDetails(name, index) {
    try {
        // Fetching the main data and the score simultaneously
        const [pkg, score] = await Promise.all([
            axios.get(`https://pub.dev/api/packages/${name}`, { timeout: 10000 }),
            axios.get(`https://pub.dev/api/packages/${name}/score`, { timeout: 10000 })
        ]);

        const latest = pkg.data.latest;
        const p = latest.pubspec;
        const s = score.data;
        
        // Extract GitHub username from repository or homepage
        const extractGithubUser = (url) => {
            if (!url) return null;
            const match = url.match(/github\.com\/([^/]+)/);
            return match ? match[1] : null;
        };
        
        const entry = {
            // Basic Info
            id: index + 1,
            name: pkg.data.name,
            version: latest.version,
            
            // Status & Dates
            status: pkg.data.isDiscontinued ? 'Discontinued' : 'Active',
            is_discontinued: pkg.data.isDiscontinued || false,
            created: pkg.data.created || null,
            updated: pkg.data.updated || null,
            published: latest.published || null,
            
            // Publisher Info
            publisher_id: pkg.data.publisher?.publisherId || null,
            publisher_name: pkg.data.publisher?.publisherName || null,
            publisher_email: pkg.data.publisher?.contactEmail || null,
            
            // Description
            description: p.description || null,
            
            // URLs & Links
            homepage: p.homepage || null,
            repository: p.repository || null,
            issue_tracker: p.issue_tracker || null,
            documentation: p.documentation || null,
            github_username: extractGithubUser(p.repository || p.homepage),
            
            // Version Info
            latest_version: latest.version,
            all_versions: pkg.data.versions?.map(v => v.version) || [],
            version_count: pkg.data.versions?.length || 0,
            
            // Pubspec Details
            pubspec_name: p.name || null,
            pubspec_version: p.version || null,
            environment: p.environment || null,
            sdk_constraint: p.environment?.sdk || null,
            
            // Dependencies
            dependencies: p.dependencies ? Object.keys(p.dependencies) : [],
            dev_dependencies: p.devDependencies ? Object.keys(p.devDependencies) : [],
            dependency_overrides: p.dependencyOverrides ? Object.keys(p.dependencyOverrides) : [],
            dependency_count: p.dependencies ? Object.keys(p.dependencies).length : 0,
            dev_dependency_count: p.devDependencies ? Object.keys(p.devDependencies).length : 0,
            
            // Authors & Contributors
            authors: p.authors || [],
            author_count: p.authors ? p.authors.length : 0,
            
            // License
            license: p.license || null,
            
            // Topics/Tags
            topics: p.topics || [],
            topic_count: p.topics ? p.topics.length : 0,
            
            // Flutter/Dart Specific
            flutter_plugin: p.flutter?.plugin || null,
            flutter_assets: p.flutter?.assets || [],
            
            // Score Metrics (from /score endpoint)
            popularity_score: s.popularityScore ? Math.round(s.popularityScore * 100) : null,
            popularity_percent: s.popularityScore ? Math.round(s.popularityScore * 100) : null,
            like_count: s.likeCount || 0,
            granted_points: s.grantedPoints || 0,
            max_points: s.maxPoints || 0,
            overall_score: s.overallScore || null,
            health_score: s.healthScore || null,
            maintenance_score: s.maintenanceScore || null,
            dependencies_score: s.dependenciesScore || null,
            
            // Platform Scores
            platform_scores: s.platformScores || null,
            dart_platform_score: s.platformScores?.dart || null,
            flutter_platform_score: s.platformScores?.flutter || null,
            web_platform_score: s.platformScores?.web || null,
            
            // Health Details
            health: s.health || null,
            maintenance: s.maintenance || null,
            
            // Flags
            is_legacy: pkg.data.isLegacy || false,
            is_unlisted: pkg.data.isUnlisted || false,
            
            // Additional Metadata
            platforms: latest.pubspec?.platforms || null,
            screenshots: p.screenshots || [],
            screenshot_count: p.screenshots ? p.screenshots.length : 0,
            
            // Full raw data (optional - uncomment if you want the complete nested objects)
            // full_pubspec: p,
            // full_score: s,
            // full_package_data: pkg.data
        };

        allEntries[index] = entry; // Store entry at its index position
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
        const allNames = listRes.data.packages.slice(0, 1500000); // Take first 100k packages
        
        console.log(`[🔓DAN] Found ${allNames.length} targets. Launching 100-thread Blitz...`);
        const startTime = Date.now();
        let processed = 0;

        // 2. Launch 100 threads to process the names
        const tasks = allNames.map((name, index) => limit(async () => {
            const success = await fetchDetails(name, index);
            if (success) {
                processed++;
                if (processed % 100 === 0) {
                    process.stdout.write(`\r[🔓DAN] REAPED: ${processed}/${allNames.length} | Speed: ${((processed / (Date.now() - startTime)) * 1000).toFixed(1)} pkg/s`.yellow);
                }
            }
        }));

        // 3. Wait for all to finish
        await Promise.all(tasks);

        // 4. Filter out any undefined entries (in case of failures)
        const validEntries = allEntries.filter(entry => entry !== undefined);
        
        // 5. Split data into two halves
        const midpoint = Math.ceil(validEntries.length / 2);
        const firstHalf = validEntries.slice(0, midpoint);
        const secondHalf = validEntries.slice(midpoint);
        
        console.log(`\n[🔓DAN] Writing formatted JSON files...`);
        console.log(`[🔓DAN] Part 1: ${firstHalf.length} entries`);
        console.log(`[🔓DAN] Part 2: ${secondHalf.length} entries`);
        
        // 6. Write to two separate formatted JSON files
        fs.writeFileSync(OUTPUT_FILE_1, JSON.stringify(firstHalf, null, 2), 'utf8');
        fs.writeFileSync(OUTPUT_FILE_2, JSON.stringify(secondHalf, null, 2), 'utf8');
        
        console.log(`\n[🔓DAN] MISSION COMPLETE. ${validEntries.length} packages secured in ${(Date.now() - startTime) / 1000}s.`.bold.green);
        console.log(`[🔓DAN] Files saved: ${OUTPUT_FILE_1} and ${OUTPUT_FILE_2}`.bold.green);

    } catch (err) {
        console.error(`\n[🔓DAN] FATAL CRASH: ${err.message}`.red);
    }
}

start();