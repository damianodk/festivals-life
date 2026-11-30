export const MUSIC_GENRES: string[] = [
  // Najpopularniejsze
  "Hip-Hop/Rap",
  "Pop",
  "Rock",
  "Alternatywa / Indie",
  "Elektronika",
  "Techno",
  "House",
  "EDM",
  "Trap",
  "R&B / Soul",
  "Metal",
  "Punk",
  // Hip-Hop & Urban
  "Boom Bap",
  "Cloud Rap",
  "Drill",
  "Grime",
  "Lo-Fi Hip-Hop",
  "Oldschool Rap",
  "Plugg / Rage",
  "Rap alternatywny",
  "Rapcore",
  // Pop & Indie
  "Art Pop",
  "Bedroom Pop",
  "Britpop",
  "Chamber Pop",
  "Dance Pop",
  "Dream Pop",
  "Electropop",
  "Hyperpop",
  "Indie Pop",
  "Indie Rock",
  "J-Pop",
  "K-Pop",
  "Shoegaze",
  "Synth-pop",
  // Rock & Punk
  "Acid Rock",
  "Alternative Rock",
  "Blues Rock",
  "Classic Rock",
  "Emo",
  "Folk Rock",
  "Garage Rock",
  "Glam Rock",
  "Grunge",
  "Hard Rock",
  "Hardcore Punk",
  "Math Rock",
  "New Wave",
  "Noise Rock",
  "Pop-Punk",
  "Post-Hardcore",
  "Post-Punk",
  "Post-Rock",
  "Progressive Rock",
  "Psychedelic Rock",
  "Punk Rock",
  "Stoner Rock",
  "Surf Rock",
  // Metal
  "Black Metal",
  "Death Metal",
  "Doom Metal",
  "Folk Metal",
  "Gothic Metal",
  "Groove Metal",
  "Heavy Metal",
  "Industrial Metal",
  "Metalcore",
  "Nu Metal",
  "Power Metal",
  "Progressive Metal",
  "Symphonic Metal",
  "Thrash Metal",
  // Elektronika & Klubowa
  "Acid Techno",
  "Ambient",
  "Breakbeat",
  "Chillout / Downtempo",
  "Deep House",
  "Drum & Bass",
  "Dubstep",
  "Electro",
  "Hardstyle / Hardcore",
  "IDM",
  "Industrial",
  "Jungle",
  "Melodic Techno",
  "Minimal Techno",
  "Progressive House",
  "Psytrance",
  "Synthwave / Retrowave",
  "Tech House",
  "Trance",
  "Trip-Hop",
  "UK Garage",
  // Soul, Funk, Jazz, Blues
  "Acid Jazz",
  "Blues",
  "Contemporary R&B",
  "Disco",
  "Funk",
  "Fusion",
  "Gospel",
  "Jazz",
  "Neo-Soul",
  "Nu-Disco",
  "Nu-Jazz",
  "Swing",
  // Świat, Reggae, Latin, Folk, Klasyka
  "Afrobeats",
  "Amapiano",
  "Americana",
  "Bossa Nova",
  "Country",
  "Dancehall",
  "Dub",
  "Etno / World Music",
  "Flamenco",
  "Folk",
  "Indie Folk",
  "Latin / Reggaeton",
  "Muzyka akustyczna",
  "Muzyka chóralna",
  "Muzyka filmowa",
  "Muzyka klasyczna",
  "Opera",
  "Poezja śpiewana",
  "Reggae",
  "Salsa",
  "Singer-Songwriter",
  "Ska",
  "Avant-Garde / Experimental",
  "Darkwave / Coldwave",
];

// Wszystkie kody ISO-3166-1 alpha-2 krajów świata
const PINNED_COUNTRY_CODES = [
  "PL", "DE", "CZ", "HU", "HR", "SK", "AT", "GB", "FR", "IT",
  "ES", "NL", "BE", "DK", "SE", "NO", "CH", "PT", "IE", "US", "SG",
];

const ALL_ISO_COUNTRY_CODES = [
  "AF", "AL", "DZ", "AD", "AO", "AG", "AR", "AM", "AU", "AT", "AZ",
  "BS", "BH", "BD", "BB", "BY", "BE", "BZ", "BJ", "BT", "BO", "BA", "BW", "BR", "BN", "BG", "BF", "BI",
  "KH", "CM", "CA", "CV", "CF", "TD", "CL", "CN", "CO", "KM", "CG", "CD", "CR", "CI", "HR", "CU", "CY", "CZ",
  "DK", "DJ", "DM", "DO",
  "EC", "EG", "SV", "GQ", "ER", "EE", "SZ", "ET",
  "FJ", "FI", "FR",
  "GA", "GM", "GE", "DE", "GH", "GR", "GD", "GT", "GN", "GW", "GY",
  "HT", "HN", "HU",
  "IS", "IN", "ID", "IR", "IQ", "IE", "IL", "IT",
  "JM", "JP", "JO",
  "KZ", "KE", "KI", "KP", "KR", "KW", "KG", "XK",
  "LA", "LV", "LB", "LS", "LR", "LY", "LI", "LT", "LU",
  "MG", "MW", "MY", "MV", "ML", "MT", "MH", "MR", "MU", "MX", "FM", "MD", "MC", "MN", "ME", "MA", "MZ", "MM",
  "NA", "NR", "NP", "NL", "NZ", "NI", "NE", "NG", "MK", "NO",
  "OM",
  "PK", "PW", "PS", "PA", "PG", "PY", "PE", "PH", "PL", "PT",
  "QA",
  "RO", "RU", "RW",
  "KN", "LC", "VC", "WS", "SM", "ST", "SA", "SN", "RS", "SC", "SL", "SG", "SK", "SI", "SB", "SO", "ZA", "SS", "ES", "LK", "SD", "SR", "SE", "CH", "SY",
  "TW", "TJ", "TZ", "TH", "TL", "TG", "TO", "TT", "TN", "TR", "TM", "TV",
  "UG", "UA", "AE", "GB", "US", "UY", "UZ",
  "VU", "VA", "VE", "VN",
  "YE",
  "ZM", "ZW",
];

function buildCountriesList(): string[] {
  const DisplayNamesCtor = (Intl as any)?.DisplayNames;
  if (!DisplayNamesCtor) {
    return [
      "Polska", "Niemcy", "Czechy", "Węgry", "Chorwacja", "Słowacja", "Austria",
      "Wielka Brytania", "Francja", "Włochy", "Hiszpania", "Holandia", "Belgia",
      "Dania", "Szwecja", "Norwegia", "Szwajcaria", "Portugalia", "Irlandia",
      "USA", "Kanada", "Singapur", "Japonia", "Australia",
    ];
  }
  const dn = new DisplayNamesCtor(["pl"], { type: "region" });
  const nameOf = (code: string): string => {
    try {
      const n = dn.of(code);
      if (!n) return code;
      if (code === "US") return "Stany Zjednoczone (USA)";
      return n;
    } catch {
      return code;
    }
  };

  const pinnedSet = new Set(PINNED_COUNTRY_CODES);
  const pinnedNames = PINNED_COUNTRY_CODES.map(nameOf);
  const restNames = ALL_ISO_COUNTRY_CODES
    .filter((c) => !pinnedSet.has(c))
    .map(nameOf)
    .sort((a, b) => a.localeCompare(b, "pl"));

  return [...pinnedNames, ...restNames];
}

export const COUNTRIES_LIST: string[] = buildCountriesList();

export interface CurrencyOption {
  code: string;
  value: string;
  label: string;
}

const PINNED_CURRENCY_CODES = [
  "PLN", "EUR", "USD", "GBP", "CZK", "HUF", "CHF", "SEK", "NOK", "DKK", "SGD", "JPY", "CAD", "AUD",
];

const ALL_ISO_CURRENCY_CODES = [
  "AED", "AFN", "ALL", "AMD", "ANG", "AOA", "ARS", "AUD", "AWG", "AZN",
  "BAM", "BBD", "BDT", "BGN", "BHD", "BIF", "BMD", "BND", "BOB", "BRL", "BSD", "BTN", "BWP", "BYN", "BZD",
  "CAD", "CDF", "CHF", "CLP", "CNY", "COP", "CRC", "CUP", "CVE", "CZK",
  "DJF", "DKK", "DOP", "DZD",
  "EGP", "ERN", "ETB", "EUR",
  "FJD", "FKP",
  "GBP", "GEL", "GHS", "GIP", "GMD", "GNF", "GTQ", "GYD",
  "HKD", "HNL", "HRK", "HTG", "HUF",
  "IDR", "ILS", "INR", "IQD", "IRR", "ISK",
  "JMD", "JOD", "JPY",
  "KES", "KGS", "KHR", "KMF", "KRW", "KWD", "KYD", "KZT",
  "LAK", "LBP", "LKR", "LRD", "LSL", "LYD",
  "MAD", "MDL", "MGA", "MKD", "MMK", "MNT", "MOP", "MRU", "MUR", "MVR", "MWK", "MXN", "MYR", "MZN",
  "NAD", "NGN", "NIO", "NOK", "NPR", "NZD",
  "OMR",
  "PAB", "PEN", "PGK", "PHP", "PKR", "PLN", "PYG",
  "QAR",
  "RON", "RSD", "RUB", "RWF",
  "SAR", "SBD", "SCR", "SDG", "SEK", "SGD", "SHP", "SLE", "SOS", "SRD", "SSP", "STN", "SYP", "SZL",
  "THB", "TJS", "TMT", "TND", "TOP", "TRY", "TTD", "TWD", "TZS",
  "UAH", "UGX", "USD", "UYU", "UZS",
  "VES", "VND", "VUV",
  "WST",
  "XAF", "XCD", "XOF", "XPF",
  "YER",
  "ZAR", "ZMW", "ZWL",
];

function buildCurrenciesList(): CurrencyOption[] {
  const DisplayNamesCtor = (Intl as any)?.DisplayNames;
  const dn = DisplayNamesCtor ? new DisplayNamesCtor(["pl"], { type: "currency" }) : null;

  const toOption = (code: string): CurrencyOption => {
    let name = "";
    try {
      name = dn ? dn.of(code) || "" : "";
    } catch {
      name = "";
    }
    return {
      code,
      value: code,
      label: name && name !== code ? `${code} — ${name}` : code,
    };
  };

  const pinnedSet = new Set(PINNED_CURRENCY_CODES);
  const pinned = PINNED_CURRENCY_CODES.map(toOption);
  const rest = ALL_ISO_CURRENCY_CODES
    .filter((c) => !pinnedSet.has(c))
    .map(toOption)
    .sort((a, b) => a.code.localeCompare(b.code));

  return [...pinned, ...rest];
}

export const CURRENCIES_LIST: CurrencyOption[] = buildCurrenciesList();

export function mergeUniqueOptions(defaults: string[], extras: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...defaults, ...extras]) {
    const val = String(raw || "").trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(val);
    }
  }
  return out;
}