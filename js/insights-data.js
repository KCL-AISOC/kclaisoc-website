/* Canonical entries for the Insights archive and the homepage.
   Dates are ISO dates. Reading minutes round up the article body word count
   at 200 words per minute, excluding the byline and references.
   After editing this list, refresh the static HTML with:
     node design-src/render-insights.cjs
*/
const AISOC_INSIGHTS = {
  assetClasses: {
    'private-equity': 'Private Equity',
    'hedge-funds': 'Hedge Funds',
    infrastructure: 'Infrastructure',
    'real-assets': 'Real Assets',
    'private-credit': 'Private Credit',
    'venture-capital': 'Venture Capital'
  },
  articles: [
    {
      title: 'The Great Concentration: Why Record Venture Funding Is Not the Boom It Looks Like',
      url: 'vc-concentration-article.html',
      assetClass: 'venture-capital',
      date: '2026-08-06',
      author: 'Aashna Agarwal',
      summary: 'Four companies took nearly two thirds of Q1 2026 venture funding. What that concentration means for founders, funds and venture returns.',
      featured: false,
      readingMinutes: 9
    },
    {
      title: "The Fund That Couldn't See Itself",
      url: 'situational-awareness-article.html',
      assetClass: 'hedge-funds',
      date: '2026-08-01',
      author: 'Muntasir Ali',
      summary: "What Situational Awareness LP's losses reveal about leverage, thesis risk and the cost of being early.",
      featured: false,
      readingMinutes: 4
    },
    {
      title: 'The $3.8 Trillion Traffic Jam: Why Private Equity Cannot Sell',
      url: 'pe-exit-crisis-article.html',
      assetClass: 'private-equity',
      date: '2026-07-09',
      author: 'Muntasir Ali',
      summary: 'Why private equity exits have stalled and what continuation vehicles and NAV loans reveal about how the industry is coping.',
      featured: false,
      readingMinutes: 4
    },
    {
      title: "The Algorithm's New Author: How AI Is Rewriting the Role of the Quant",
      url: 'hedge-fund-ai-article.html',
      assetClass: 'hedge-funds',
      date: '2026-07-05',
      author: 'Purujit Aggarwal',
      summary: 'How Man Group, Two Sigma, Bridgewater and D.E. Shaw are using AI to write, backtest and execute trading strategies.',
      featured: false,
      readingMinutes: 7
    },
    {
      title: "The Private Equity Gap: What King's Endowment Reveals About the Limits of the Yale Model",
      url: 'private-equity-article.html',
      assetClass: 'private-equity',
      date: '2026-07-01',
      author: 'Muntasir Ali',
      summary: 'Why the endowment model is under pressure as UK universities are being asked to catch up.',
      featured: false,
      readingMinutes: 4
    },
    {
      title: "The Anti-Yale-Model Endowment: Inside King's £341m Fund",
      url: 'endowment-article.html',
      assetClass: null,
      topic: 'Endowments',
      date: '2026-06-28',
      author: 'Muntasir Ali',
      summary: "Why King's endowment looks different from Harvard's and what that tells us about institutional investing in the UK.",
      featured: false,
      readingMinutes: 5
    },
    {
      title: 'Why Infrastructure Is the Fastest-Growing Alternative Asset Class',
      url: 'infrastructure-article.html',
      assetClass: 'infrastructure',
      date: '2026-06-18',
      author: 'Muntasir Ali',
      summary: 'From data centres to clean energy, the forces driving demand for infrastructure in private markets.',
      featured: false,
      readingMinutes: 6
    }
  ]
};

if (typeof module === 'object' && module.exports) module.exports = AISOC_INSIGHTS;
else window.AISOC_INSIGHTS = AISOC_INSIGHTS;
