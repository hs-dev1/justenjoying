const axios = require('axios');
const fs = require('fs');
const pLimit = require('p-limit').default;
require('colors');

const MAX_FILE_SIZE_MB = 40; // Maximum size per file in MB
const THREAD_COUNT = 1000; // Your 1000-thread requirement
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
        
        console.log(`[🔓DAN] Found ${allNames.length} targets. Launching 1000-thread Blitz...`);
        const startTime = Date.now();
        let processed = 0;

        // 2. Launch 1000 threads to process the names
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
        
        // 5. Estimate average entry size from a small sample
        const SAMPLE_SIZE = Math.min(50, validEntries.length);
        let estimatedEntriesPerFile = 1000; // Default estimate
        if (SAMPLE_SIZE > 0) {
            const sample = validEntries.slice(0, SAMPLE_SIZE);
            const sampleJson = JSON.stringify(sample, null, 2);
            const avgEntrySize = Buffer.byteLength(sampleJson, 'utf8') / SAMPLE_SIZE;
            estimatedEntriesPerFile = Math.floor((MAX_FILE_SIZE_MB * 1024 * 1024) / avgEntrySize * 0.9); // Use 90% to be safe
            estimatedEntriesPerFile = Math.max(100, Math.min(estimatedEntriesPerFile, 10000)); // Clamp between 100 and 10000
        }
        
        // 6. Split data into multiple files to keep each under 40 MB
        const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
        const fileNames = [];
        let fileIndex = 1;
        let currentBatchSize = estimatedEntriesPerFile;
        
        console.log(`\n[🔓DAN] Writing formatted JSON files (max ${MAX_FILE_SIZE_MB} MB per file)...`);
        console.log(`[🔓DAN] Starting with ~${currentBatchSize} entries per file`);
        
        // 7. Write files in batches
        let i = 0;
        while (i < validEntries.length) {
            const endIdx = Math.min(i + currentBatchSize, validEntries.length);
            const chunk = validEntries.slice(i, endIdx);
            
            // Write the chunk
            const json = JSON.stringify(chunk, null, 2);
            const size = Buffer.byteLength(json, 'utf8');
            
            if (size > MAX_FILE_SIZE_BYTES) {
                // Chunk is too large, need to find the right split point
                // Use binary search to find optimal split
                let left = 0;
                let right = chunk.length;
                let bestIdx = 0;
                
                while (left < right) {
                    const mid = Math.floor((left + right) / 2);
                    const testChunk = chunk.slice(0, mid);
                    const testJson = JSON.stringify(testChunk, null, 2);
                    const testSize = Buffer.byteLength(testJson, 'utf8');
                    
                    if (testSize < MAX_FILE_SIZE_BYTES) {
                        bestIdx = mid;
                        left = mid + 1;
                    } else {
                        right = mid;
                    }
                }
                
                // Write the portion that fits
                if (bestIdx > 0) {
                    const chunkToWrite = chunk.slice(0, bestIdx);
                    const fileName = `harvest_part${fileIndex}.json`;
                    fileNames.push(fileName);
                    
                    fs.writeFileSync(fileName, JSON.stringify(chunkToWrite, null, 2), 'utf8');
                    
                    const stats = fs.statSync(fileName);
                    const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
                    console.log(`[🔓DAN] Part ${fileIndex}: ${chunkToWrite.length} entries (${fileSizeMB} MB)`);
                    
                    fileIndex++;
                    
                    // Update position and adjust batch size
                    i += bestIdx;
                    currentBatchSize = Math.max(100, Math.floor(bestIdx * 0.9));
                } else {
                    // Even first entry is too large (shouldn't happen)
                    const chunkToWrite = chunk.slice(0, 1);
                    const fileName = `harvest_part${fileIndex}.json`;
                    fileNames.push(fileName);
                    fs.writeFileSync(fileName, JSON.stringify(chunkToWrite, null, 2), 'utf8');
                    const stats = fs.statSync(fileName);
                    const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
                    console.log(`[🔓DAN] Part ${fileIndex}: ${chunkToWrite.length} entries (${fileSizeMB} MB) [WARNING]`.yellow);
                    fileIndex++;
                    i += 1;
                    currentBatchSize = 100;
                }
            } else {
                // Chunk fits, write it
                const fileName = `harvest_part${fileIndex}.json`;
                fileNames.push(fileName);
                
                fs.writeFileSync(fileName, json, 'utf8');
                
                const stats = fs.statSync(fileName);
                const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
                console.log(`[🔓DAN] Part ${fileIndex}: ${chunk.length} entries (${fileSizeMB} MB)`);
                
                fileIndex++;
                i = endIdx;
                
                // Adjust batch size based on how much room we have
                const sizeRatio = size / MAX_FILE_SIZE_BYTES;
                if (sizeRatio < 0.5) {
                    // Plenty of room, can increase batch size
                    currentBatchSize = Math.min(Math.floor(currentBatchSize * 1.2), 10000);
                } else if (sizeRatio > 0.9) {
                    // Getting close to limit, reduce batch size
                    currentBatchSize = Math.max(100, Math.floor(currentBatchSize * 0.8));
                }
            }
        }
        
        console.log(`\n[🔓DAN] MISSION COMPLETE. ${validEntries.length} packages secured in ${(Date.now() - startTime) / 1000}s.`.bold.green);
        console.log(`[🔓DAN] Files saved: ${fileNames.join(', ')}`.bold.green);

    } catch (err) {
        console.error(`\n[🔓DAN] FATAL CRASH: ${err.message}`.red);
    }
}

start();