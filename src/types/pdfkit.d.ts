declare module "pdfkit" {
  import { Writable } from "stream";

  interface PDFKitDocument extends Writable {
    y: number;
    x: number;
    page: { width: number; height: number };
    addPage(options?: Record<string, unknown>): PDFKitDocument;
    switchToPage(n: number): PDFKitDocument;
    bufferedPageRange(): { start: number; count: number };
    font(name: string, size?: number): PDFKitDocument;
    fontSize(size: number): PDFKitDocument;
    fillColor(color: string): PDFKitDocument;
    text(str: string, x?: number | Record<string, unknown>, y?: number | Record<string, unknown>, options?: Record<string, unknown>): PDFKitDocument;
    moveDown(n?: number): PDFKitDocument;
    rect(x: number, y: number, w: number, h: number): PDFKitDocument;
    fill(color?: string): PDFKitDocument;
    stroke(): PDFKitDocument;
    strokeColor(color: string): PDFKitDocument;
    lineWidth(w: number): PDFKitDocument;
    moveTo(x: number, y: number): PDFKitDocument;
    lineTo(x: number, y: number): PDFKitDocument;
    end(): void;
  }

  class PDFDocument extends Writable implements PDFKitDocument {
    constructor(options?: Record<string, unknown>);
    y: number;
    x: number;
    page: { width: number; height: number };
    addPage(options?: Record<string, unknown>): PDFKitDocument;
    switchToPage(n: number): PDFKitDocument;
    bufferedPageRange(): { start: number; count: number };
    font(name: string, size?: number): PDFKitDocument;
    fontSize(size: number): PDFKitDocument;
    fillColor(color: string): PDFKitDocument;
    text(str: string, x?: number | Record<string, unknown>, y?: number | Record<string, unknown>, options?: Record<string, unknown>): PDFKitDocument;
    moveDown(n?: number): PDFKitDocument;
    rect(x: number, y: number, w: number, h: number): PDFKitDocument;
    fill(color?: string): PDFKitDocument;
    stroke(): PDFKitDocument;
    strokeColor(color: string): PDFKitDocument;
    lineWidth(w: number): PDFKitDocument;
    moveTo(x: number, y: number): PDFKitDocument;
    lineTo(x: number, y: number): PDFKitDocument;
    end(): void;
  }

  export default PDFDocument;
}
