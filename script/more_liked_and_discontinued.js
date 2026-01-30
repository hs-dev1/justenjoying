const fs = require('fs');
const path = require('path');

console.log('🔍 Searching for discontinued packages sorted by likes...\n');

// Configuration
const MAX_RESULTS = 500; // Top N packages to save
const OUTPUT_FILE = 'discontinued_packages_by_likes.json';

// Get all harvest files
const harvestFiles = fs.readdirSync(path.join(__dirname, '..'))
    .filter(f => f.startsWith('harvest_part') && f.endsWith('.json'))
    .sort();

if (harvestFiles.length === 0) {
    console.error('❌ No harvest files found!');
    process.exit(1);
}

console.log(`📂 Found ${harvestFiles.length} harvest files to process\n`);

const allResults = [];
let totalPackagesProcessed = 0;

// Process each harvest file
harvestFiles.forEach((file, fileIndex) => {
    const filePath = path.join(__dirname, '..', file);
    console.log(`📖 Processing ${file} (${fileIndex + 1}/${harvestFiles.length})...`);
    
    try {
        const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        totalPackagesProcessed += data.length;
        
        // Filter for discontinued packages
        const discontinued = data.filter(pkg => pkg.is_discontinued === true);
        
        if (discontinued.length > 0) {
            console.log(`   ✓ Found ${discontinued.length} discontinued packages`);
            allResults.push(...discontinued);
        } else {
            console.log(`   ✓ No discontinued packages in this file`);
        }
    } catch (err) {
        console.error(`   ❌ Error reading ${file}: ${err.message}`);
    }
});

console.log(`\n📊 Total packages processed: ${totalPackagesProcessed}`);
console.log(`📊 Total discontinued packages found: ${allResults.length}\n`);

if (allResults.length === 0) {
    console.log('❌ No discontinued packages found.');
    process.exit(0);
}

// Sort by likes (descending)
console.log('🔄 Sorting by likes (descending)...');
allResults.sort((a, b) => {
    const likesA = a.like_count || 0;
    const likesB = b.like_count || 0;
    return likesB - likesA; // Descending order
});

// Take top N results
const topResults = allResults.slice(0, MAX_RESULTS);

console.log(`\n📈 Top ${topResults.length} discontinued packages by likes:\n`);

// Display summary
topResults.forEach((pkg, idx) => {
    const likes = pkg.like_count || 0;
    const name = pkg.name || 'Unknown';
    const version = pkg.version || 'N/A';
    console.log(`${String(idx + 1).padStart(3)}. ${name.padEnd(40)} - ${String(likes).padStart(6)} likes (v${version})`);
});

// Prepare output data with additional stats
const outputData = {
    metadata: {
        total_packages_processed: totalPackagesProcessed,
        total_discontinued_found: allResults.length,
        top_n_saved: topResults.length,
        generated_at: new Date().toISOString(),
        criteria: {
            is_discontinued: true,
            sorted_by: 'like_count (descending)'
        }
    },
    packages: topResults.map((pkg, idx) => ({
        rank: idx + 1,
        name: pkg.name,
        version: pkg.version,
        like_count: pkg.like_count || 0,
        popularity_score: pkg.popularity_score,
        popularity_percent: pkg.popularity_percent,
        granted_points: pkg.granted_points,
        max_points: pkg.max_points,
        status: pkg.status,
        is_discontinued: pkg.is_discontinued,
        published: pkg.published,
        updated: pkg.updated,
        description: pkg.description,
        repository: pkg.repository,
        homepage: pkg.homepage,
        github_username: pkg.github_username,
        publisher_name: pkg.publisher_name,
        publisher_id: pkg.publisher_id,
        license: pkg.license,
        topics: pkg.topics,
        version_count: pkg.version_count,
        dependency_count: pkg.dependency_count,
        overall_score: pkg.overall_score,
        health_score: pkg.health_score,
        maintenance_score: pkg.maintenance_score
    }))
};

// Save to file
const outputPath = path.join(__dirname, '..', OUTPUT_FILE);
fs.writeFileSync(outputPath, JSON.stringify(outputData, null, 2), 'utf8');

const fileSize = (fs.statSync(outputPath).size / 1024).toFixed(2);
console.log(`\n✅ Results saved to: ${OUTPUT_FILE} (${fileSize} KB)`);
console.log(`\n📋 Summary:`);
console.log(`   - Total discontinued packages: ${allResults.length}`);
console.log(`   - Top ${topResults.length} saved to file`);
console.log(`   - Highest likes: ${topResults[0]?.like_count || 0} (${topResults[0]?.name || 'N/A'})`);
console.log(`   - Lowest likes in top ${topResults.length}: ${topResults[topResults.length - 1]?.like_count || 0}`);
