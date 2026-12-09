declare module "pdfmake/build/pdfmake" {
  const pdfMake: typeof import("pdfmake");
  export default pdfMake;
}

declare module "pdfmake/build/vfs_fonts" {
  const vfs: Record<string, string>;
  export default vfs;
}

declare module "pdfmake/build/standard-fonts/Courier" {
  const fontContainer: {
    standardFonts: unknown[];
    fonts: Record<string, Record<string, string>>;
  };
  export default fontContainer;
}
