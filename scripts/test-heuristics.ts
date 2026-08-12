import { parseFromHeader, parseListUnsubscribe, calculateNewsletterScore } from '../services/gmail/heuristics';

interface TestResult {
  name: string;
  success: boolean;
  error?: string;
}

const tests: Array<{ name: string; run: () => void }> = [
  // 1. Testing From header parsing
  {
    name: 'parseFromHeader: Standard name and email',
    run: () => {
      const res = parseFromHeader('Nike <news@nike.com>');
      assertEqual(res.name, 'Nike');
      assertEqual(res.email, 'news@nike.com');
    },
  },
  {
    name: 'parseFromHeader: Email only (no brackets)',
    run: () => {
      const res = parseFromHeader('news@nike.com');
      assertEqual(res.name, null);
      assertEqual(res.email, 'news@nike.com');
    },
  },
  {
    name: 'parseFromHeader: Double quoted name and brackets',
    run: () => {
      const res = parseFromHeader('"Nike News" <news@nike.com>');
      assertEqual(res.name, 'Nike News');
      assertEqual(res.email, 'news@nike.com');
    },
  },
  {
    name: 'parseFromHeader: Strange address format',
    run: () => {
      const res = parseFromHeader('strange-address-format.com');
      assertEqual(res.name, null);
      assertEqual(res.email, 'strange-address-format.com');
    },
  },

  // 2. Testing List-Unsubscribe header parsing
  {
    name: 'parseListUnsubscribe: Mailto link only',
    run: () => {
      const res = parseListUnsubscribe('<mailto:unsub@nike.com?subject=unsub>');
      assertEqual(res.hasUnsubscribe, true);
      assertEqual(res.unsubscribeUrl, 'mailto:unsub@nike.com?subject=unsub');
      assertEqual(res.unsubscribeType, 'mailto');
    },
  },
  {
    name: 'parseListUnsubscribe: HTTP URL only',
    run: () => {
      const res = parseListUnsubscribe('<https://nike.com/unsubscribe>');
      assertEqual(res.hasUnsubscribe, true);
      assertEqual(res.unsubscribeUrl, 'https://nike.com/unsubscribe');
      assertEqual(res.unsubscribeType, 'http');
    },
  },
  {
    name: 'parseListUnsubscribe: One-click HTTP unsubscribe',
    run: () => {
      const res = parseListUnsubscribe('<https://nike.com/unsubscribe>', 'List-Unsubscribe=One-Click');
      assertEqual(res.hasUnsubscribe, true);
      assertEqual(res.unsubscribeUrl, 'https://nike.com/unsubscribe');
      assertEqual(res.unsubscribeType, 'one-click');
    },
  },
  {
    name: 'parseListUnsubscribe: Multiple links (HTTPS + Mailto) - prefers HTTPS',
    run: () => {
      const res = parseListUnsubscribe('<mailto:unsub@nike.com>, <https://nike.com/unsubscribe>');
      assertEqual(res.hasUnsubscribe, true);
      assertEqual(res.unsubscribeUrl, 'https://nike.com/unsubscribe');
      assertEqual(res.unsubscribeType, 'http');
    },
  },
  {
    name: 'parseListUnsubscribe: Empty or invalid headers',
    run: () => {
      const res1 = parseListUnsubscribe('');
      assertEqual(res1.hasUnsubscribe, false);
      assertEqual(res1.unsubscribeUrl, null);

      const res2 = parseListUnsubscribe('not-a-link');
      assertEqual(res2.hasUnsubscribe, false);
      assertEqual(res2.unsubscribeUrl, null);
    },
  },

  // 3. Testing newsletter score calculation
  {
    name: 'calculateNewsletterScore: High score newsletter',
    run: () => {
      const headers = {
        from: 'Nike <news@nike.com>',
        listUnsubscribe: '<https://nike.com/unsubscribe>',
        listId: 'nike-promotions',
        precedence: 'bulk',
      };
      const score = calculateNewsletterScore(headers, ['CATEGORY_PROMOTIONS']);
      // Should be 100 because List-Unsubscribe(60) + List-ID(20) + Precedence bulk(20) + category promo(20) = 120 (capped at 100)
      assertEqual(score, 100);
    },
  },
  {
    name: 'calculateNewsletterScore: Regular contact (no headers)',
    run: () => {
      const headers = {
        from: 'Jean Dupont <jean.dupont@gmail.com>',
      };
      const score = calculateNewsletterScore(headers, ['INBOX', 'UNREAD']);
      assertEqual(score, 0);
    },
  },
  {
    name: 'calculateNewsletterScore: No-reply notification with updates label',
    run: () => {
      const headers = {
        from: 'no-reply@notion.so',
      };
      const score = calculateNewsletterScore(headers, ['CATEGORY_UPDATES']);
      // prefix no-reply (20) + updates label (10) = 30
      assertEqual(score, 30);
    },
  },
];

function assertEqual(actual: any, expected: any) {
  if (actual !== expected) {
    throw new Error(`Expected [${expected}] but got [${actual}]`);
  }
}

// Run all test cases
let successCount = 0;
const failures: TestResult[] = [];

console.log('=== Running MailCleaner Heuristics Tests ===');

for (const t of tests) {
  try {
    t.run();
    console.log(`✓ ${t.name}`);
    successCount++;
  } catch (err: any) {
    console.log(`✗ ${t.name}`);
    failures.push({ name: t.name, success: false, error: err.message });
  }
}

console.log('\n=== Test Summary ===');
console.log(`Total tests run: ${tests.length}`);
console.log(`Passed: ${successCount}`);
console.log(`Failed: ${failures.length}`);

if (failures.length > 0) {
  console.log('\n--- Failures details ---');
  for (const f of failures) {
    console.log(`- ${f.name}: ${f.error}`);
  }
  process.exit(1);
} else {
  console.log('\nAll tests passed successfully! 🎉');
  process.exit(0);
}
