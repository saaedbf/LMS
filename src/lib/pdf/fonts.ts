import { Font } from "@react-pdf/renderer";

const DEFAULT_REGULAR_FONT =
  "/fonts/iransans-fanum/ttf/IRANSansWeb(FaNum).ttf";
const DEFAULT_BOLD_FONT =
  "/fonts/iransans-fanum/ttf/IRANSansWeb(FaNum)_Bold.ttf";

let fontsRegistered = false;

/**
 * Registers the IRAN Sans font family once per JS runtime.
 *
 * Browser/code paths use the public font URLs, while server routes pass
 * base64 data URLs read from disk (relative /fonts paths don't resolve in Node).
 */
export function ensureIranSansFonts(regularFont?: string, boldFont?: string) {
  if (fontsRegistered) return;

  Font.register({
    family: "IRANSans",
    fonts: [
      {
        src: regularFont || DEFAULT_REGULAR_FONT,
        fontWeight: "normal",
      },
      {
        src: boldFont || DEFAULT_BOLD_FONT,
        fontWeight: "bold",
      },
    ],
  });

  fontsRegistered = true;
}
