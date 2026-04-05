// Fetches all competition data from live.ffgym.fr using Playwright
// Outputs: all_results.json
const { chromium } = require('playwright');
const fs = require('fs');

const EVENT_ID = 20042;

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const captured = {};

  page.on('response', async (response) => {
    const url = response.url();
    try {
      if (url.includes(`/api/live/events/${EVENT_ID}`) && !captured['event']) {
        captured['event'] = await response.text();
      }
      if (url.includes('/api/live/results/')) {
        const code = url.split('/api/live/results/')[1];
        captured[code] = await response.text();
      }
    } catch (e) {}
  });

  // First visit to get event info
  console.log('Navigating to event...');
  await page.goto(`https://live.ffgym.fr/result/${EVENT_ID}`, {
    waitUntil: 'networkidle',
    timeout: 30000
  });
  await page.waitForTimeout(3000);

  const eventData = JSON.parse(captured['event']);
  console.log(`Event: ${eventData.label}`);
  console.log(`Categories: ${eventData.categories.length}`);

  // Visit each category to trigger data fetch
  for (const cat of eventData.categories) {
    if (captured[cat.code]) {
      console.log(`Already have: ${cat.label}`);
      continue;
    }
    console.log(`Fetching: ${cat.label}...`);
    await page.goto(`https://live.ffgym.fr/result/${EVENT_ID}/${cat.code}`, {
      waitUntil: 'networkidle',
      timeout: 30000
    });
    await page.waitForTimeout(2000);
    console.log(`  -> ${captured[cat.code] ? captured[cat.code].length + ' bytes' : 'NOT captured'}`);
  }

  // Build output
  const allResults = {};
  for (const cat of eventData.categories) {
    if (captured[cat.code]) {
      allResults[cat.code] = {
        label: cat.label,
        code: cat.code,
        entityType: cat.entityType,
        data: JSON.parse(captured[cat.code])
      };
    }
  }

  fs.writeFileSync('all_results.json', JSON.stringify(allResults, null, 2));
  console.log(`\nSaved ${Object.keys(allResults).length} categories to all_results.json`);

  await browser.close();
})();
