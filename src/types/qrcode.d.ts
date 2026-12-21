declare module "qrcode" {
  type ErrorCorrectionLevel = "L" | "M" | "Q" | "H";

  interface QrCreateOptions {
    errorCorrectionLevel?: ErrorCorrectionLevel;
    version?: number;
    maskPattern?: number;
  }

  interface QrSymbol {
    modules: {
      size: number;
      data: Uint8Array;
    };
    version: number;
    errorCorrectionLevel: { bit: number };
    maskPattern: number;
    segments: unknown[];
  }

  const QRCode: {
    create(text: string, options?: QrCreateOptions): QrSymbol;
  };

  export default QRCode;
}
