export interface OcrLanguage {
  code: string;
  label: string;
  languageData: string;
  license: string;
  source: string;
}

/**
 * Only English is bundled. Tesseract.js and the language package are local;
 * no language data is fetched from a CDN at runtime.
 */
export const OCR_LANGUAGES: OcrLanguage[] = [
  {
    code: "eng",
    label: "English",
    languageData: "/tesseract/eng.traineddata.gz",
    license: "MIT language package; tessdata traineddata (Apache-2.0)",
    source: "tesseract.js-data eng 1.0.0 / tessdata_best_int",
  },
];

export function ocrLanguage(code: string): OcrLanguage {
  return OCR_LANGUAGES.find((language) => language.code === code) ??
    OCR_LANGUAGES[0];
}
