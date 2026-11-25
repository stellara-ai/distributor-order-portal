let frame: HTMLIFrameElement | undefined

/** Opens the browser's print dialog for a PDF, without leaving the page. */
export function printPdf(url: string): void {
  frame?.remove()
  frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  // Kept in the page while the dialog is open; a frame that is not rendered prints blank.
  frame.style.cssText = 'position:fixed;inset-inline-end:0;inset-block-end:0;width:1px;height:1px;border:0;opacity:0'
  frame.addEventListener('load', ({ currentTarget }) => {
    const view = (currentTarget as HTMLIFrameElement).contentWindow
    view?.focus()
    view?.print()
  })
  frame.src = url
  document.body.append(frame)
}
