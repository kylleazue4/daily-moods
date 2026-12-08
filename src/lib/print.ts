/* Receipt printing on business card paper, 55 x 91mm. */
const WIDTH_MM = 55;
const LENGTH_MM = 91;

const receiptLength = (heightPx: number) => Math.max(LENGTH_MM, Math.ceil((heightPx * 25.4) / 96) + 2);

/** Page rule matching the receipt's length, so the printer feeds no extra paper. */
export const receiptPage = (heightPx: number) => {
  const length = receiptLength(heightPx);
  return `@page { size: ${WIDTH_MM}mm ${length}mm; margin: 0; }`;
};

/** Puts a copy of the receipt directly in the page for printing. Returns the cleanup. */
export function preparePrint(receipt: Element) {
  const copy = receipt.cloneNode(true) as HTMLElement;
  copy.id = "print-receipt";
  document.body.append(copy);
  const page = document.createElement("style");
  const height = copy.offsetHeight;
  page.textContent = receiptPage(height);
  // Page length in screen pixels; the print styles use it to scale the receipt to whatever paper is used.
  copy.style.setProperty("--page-length", String((receiptLength(height) * 96) / 25.4));
  document.head.append(page);
  return () => {
    copy.remove();
    page.remove();
  };
}
