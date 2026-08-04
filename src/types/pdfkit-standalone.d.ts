// The standalone pdfkit build has no types of its own. It is the same class as
// the default entry point, so borrow that one's declaration.
declare module "pdfkit/js/pdfkit.standalone.js" {
  import PDFDocument from "pdfkit";
  export default PDFDocument;
}
