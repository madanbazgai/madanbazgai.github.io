import { defineConfig, triggers } from "cf/config";

const zone = "madanbajgai.com.np";

export default defineConfig({
  worker: {
    name: "madanbajgai",
    compatibilityDate: "2026-12-01",
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
    },
    triggers: [
      triggers.fetch({ pattern: "madanbajgai.com.np/*", zone }),
      triggers.fetch({ pattern: "www.madanbajgai.com.np/*", zone }),
    ],
  },
});
