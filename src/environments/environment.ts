export interface Environment {
  production: boolean;
  apiUrl: string;
  apiToken: string;
  decryptApiToken: string;
  whatsappNumber: string;
}

// Vite exposes build-time mode via import.meta.env.MODE ('development' |
// 'production' by default, or whatever --mode flag is passed to the build).
// `npm run build` / `vite build` → production; `npm run build:staging` →
// staging (see package.json / vite.config.ts), matching the Angular
// project's production/staging/development configurations.
const mode = import.meta.env.MODE;

const production: Environment = {
  production: true,
  apiUrl: 'https://api.chatomate.in',
  apiToken: 'Bearer fsjdfbefgbwegweabgwrjeagbwrejgbwregjibreagipbragrgerher',
  decryptApiToken: 'Bearer egrgre@%&%@$^greahrehreh',
  whatsappNumber: '+917046041115',
};

const staging: Environment = {
  production: false,
  apiUrl: 'https://api.beta.chatomate.in',
  apiToken: 'Bearer fsjdfbefgbwegweabgwrjeagbwrejgbwregjibreagipbragrgerher',
  decryptApiToken: 'Bearer egrgre@%&%@$^greahrehreh',
  whatsappNumber: '+917046041115',
};

const development: Environment = {
  production: false,
  apiUrl: 'https://lsmsqkxn-3300.inc1.devtunnels.ms',
  apiToken: 'Bearer 12312',
  decryptApiToken: 'Bearer egrgre@%&%@$^greahrehreh',
  whatsappNumber: '+919313234679',
};

const environments: Record<string, Environment> = {
  production,
  staging,
  development,
};

export const environment: Environment =
  environments[mode] ?? (mode === 'production' ? production : development);
