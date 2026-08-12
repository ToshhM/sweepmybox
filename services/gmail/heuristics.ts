/**
 * Extract name and email address from the Gmail 'From' header
 * Examples:
 *   "Nike <news@nike.com>" -> { name: "Nike", email: "news@nike.com" }
 *   "news@nike.com" -> { name: null, email: "news@nike.com" }
 */
export function parseFromHeader(fromHeader: string): { name: string | null; email: string } {
  if (!fromHeader) return { name: null, email: '' };

  const emailMatch = fromHeader.match(/<([^>]+)>/);
  if (emailMatch) {
    const email = emailMatch[1].trim();
    let name = fromHeader.replace(emailMatch[0], '').trim();
    // Strip leading/trailing quotation marks
    if (name.startsWith('"') && name.endsWith('"')) {
      name = name.slice(1, -1).trim();
    }
    if (name.startsWith("'") && name.endsWith("'")) {
      name = name.slice(1, -1).trim();
    }
    return { name: name || null, email };
  }

  // Handle case with no brackets
  const email = fromHeader.trim();
  return { name: null, email };
}

/**
 * Parses the List-Unsubscribe and List-Unsubscribe-Post headers to identify
 * the unsubscribe URL and mechanism.
 */
export function parseListUnsubscribe(listUnsubscribe?: string, listUnsubscribePost?: string) {
  if (!listUnsubscribe) return { hasUnsubscribe: false, unsubscribeUrl: null, unsubscribeType: null };

  // Match all URLs enclosed in angle brackets: e.g. <https://...>
  const matches = listUnsubscribe.match(/<[^>]+>/g);
  if (!matches) return { hasUnsubscribe: false, unsubscribeUrl: null, unsubscribeType: null };

  const urls = matches.map((m) => m.slice(1, -1).trim());
  const httpUrl = urls.find((url) => url.startsWith('http://') || url.startsWith('https://'));
  const mailtoUrl = urls.find((url) => url.startsWith('mailto:'));

  if (httpUrl) {
    const isOneClick = listUnsubscribePost?.toLowerCase().includes('list-unsubscribe=one-click');
    return {
      hasUnsubscribe: true,
      unsubscribeUrl: httpUrl,
      unsubscribeType: isOneClick ? 'one-click' : 'http',
    };
  }

  if (mailtoUrl) {
    return {
      hasUnsubscribe: true,
      unsubscribeUrl: mailtoUrl,
      unsubscribeType: 'mailto',
    };
  }

  return { hasUnsubscribe: false, unsubscribeUrl: null, unsubscribeType: null };
}

/**
 * Calculates a newsletter score from 0 to 100 based on standard heuristics.
 */
export function calculateNewsletterScore(
  headers: {
    from: string;
    listUnsubscribe?: string;
    listId?: string;
    precedence?: string;
  },
  labels: string[]
): number {
  let score = 0;

  // 1. List-Unsubscribe header is present (strongest indicator)
  if (headers.listUnsubscribe) {
    score += 60;
  }

  // 2. List-ID header is present
  if (headers.listId) {
    score += 20;
  }

  // 3. Precedence header indicates bulk/list
  const precedence = headers.precedence?.toLowerCase();
  if (precedence === 'bulk' || precedence === 'list') {
    score += 20;
  }

  // 4. Gmail category labels (Promotions, Social, Updates)
  const lowerLabels = labels.map((l) => l.toLowerCase());
  if (lowerLabels.includes('category_promotions')) {
    score += 20;
  }
  if (lowerLabels.includes('category_social')) {
    score += 15;
  }
  if (lowerLabels.includes('category_updates')) {
    score += 10;
  }

  // 5. From email prefix checks
  const parsedFrom = parseFromHeader(headers.from);
  if (parsedFrom.email) {
    const prefix = parsedFrom.email.split('@')[0].toLowerCase();
    const commonNewsletterPrefixes = [
      'news',
      'newsletter',
      'marketing',
      'no-reply',
      'noreply',
      'notifications',
      'notification',
      'promo',
      'promotions',
      'info',
      'alert',
      'welcome',
      'hello',
    ];
    if (commonNewsletterPrefixes.some((p) => prefix.startsWith(p) || prefix.endsWith(p))) {
      score += 20;
    }
  }

  // Cap score at 100
  return Math.min(score, 100);
}
