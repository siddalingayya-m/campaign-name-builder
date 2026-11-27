/* Campaign Name Builder: every list, pattern and limit lives here.
   All values are made up for the Brand Z demo. Settings can override them later. */
window.CNB_DEFAULTS = {
  version: 1,

  platforms: [
    { label: 'Google', code: 'GG' },
    { label: 'Meta', code: 'FB' },
    { label: 'Bing', code: 'MSB' }
  ],

  // Campaign types per platform.
  // level: where the tracking code sits ("ad_group" = one code per ad set, "ad" = one per ad).
  // products: which product choices are allowed ("All" = both, product left out of the campaign name).
  types: [
    { platform: 'Google', label: 'Brand',      code: 'BRAND',      objective: 'Lead',      level: 'ad_group', products: ['P1', 'P2'], utmSource: 'Google_Ads_Brand',      utmMedium: 'cpc' },
    { platform: 'Google', label: 'Generic',    code: 'GENERIC',    objective: 'Lead',      level: 'ad_group', products: ['P1', 'P2'], utmSource: 'Google_Ads',            utmMedium: 'cpc' },
    { platform: 'Google', label: 'Competitor', code: 'COMPETITOR', objective: 'Lead',      level: 'ad_group', products: ['All'],      utmSource: 'Google_Ads_Competitor', utmMedium: 'cpc' },
    { platform: 'Google', label: 'YouTube',    code: 'YOUTUBE',    objective: 'Awareness', level: 'ad',       products: ['All'],      utmSource: 'Google_Ads_YT',         utmMedium: 'video', creatorSet: 'video' },
    { platform: 'Meta',   label: 'Leadgen',    code: 'LEADGEN',    objective: 'Lead',      level: 'ad',       products: ['P1', 'P2'], utmSource: 'Meta_Ads',              utmMedium: 'paid_social', creatorSet: 'creator' },
    { platform: 'Meta',   label: 'Sales',      code: 'SALES',      objective: 'Sales',     level: 'ad',       products: ['P1', 'P2'], utmSource: 'Meta_Ads_Sales',        utmMedium: 'paid_social', creatorSet: 'creator' },
    { platform: 'Meta',   label: 'Awareness',  code: 'AWARENESS',  objective: 'Awareness', level: 'ad',       products: ['All'],      utmSource: 'meta_awareness',        utmMedium: 'paid_social', creatorSet: 'creator' },
    { platform: 'Bing',   label: 'Brand',      code: 'BRAND',      objective: 'Lead',      level: 'ad_group', products: ['All'],      utmSource: 'Bing_Ads_Brand',        utmMedium: 'cpc' },
    { platform: 'Bing',   label: 'Generic',    code: 'GENERIC',    objective: 'Lead',      level: 'ad_group', products: ['All'],      utmSource: 'Bing_Ads',              utmMedium: 'cpc' }
  ],

  products: [
    { label: 'Product 1', code: 'P1' },
    { label: 'Product 2', code: 'P2' },
    { label: 'Both products', code: 'All' }
  ],

  creatorSets: {
    creator: [
      { label: 'Creator A', code: 'CreatorA' },
      { label: 'Creator B', code: 'CreatorB' },
      { label: 'Creator C', code: 'CreatorC' }
    ],
    video: [
      { label: 'Vid 1', code: 'Vid1' },
      { label: 'Vid 2', code: 'Vid2' },
      { label: 'Vid 3', code: 'Vid3' }
    ]
  },

  // Kept with each saved name (for search and reporting), not printed into the names.
  audiences: ['Broad', 'Lookalike', 'Interest', 'Retargeting', 'Keyword intent'],
  locations: ['All India', 'Metro cities', 'Tier 2 cities', 'South zone'],

  people: ['Exec 1', 'Exec 2', 'Exec 3'],

  landingBase: 'https://brandz.example/lp/',
  maxLength: 40,
  maxAdsPerCreator: 5
};
