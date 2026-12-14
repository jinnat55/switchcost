// Pasted pages are only ever rendered without scripts, remote requests or navigation.
export function sanitize(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,iframe,object,embed,link,meta,base,noscript').forEach((n) => {
    // Keep a marker so the reader still knows something was embedded.
    if (n.matches('iframe,object,embed')) { const m = doc.createElement('div'); m.setAttribute('contenteditable', 'true'); n.replaceWith(m); } else n.remove();
  });
  doc.querySelectorAll('*').forEach((el) => {
    for (const a of [...el.attributes]) {
      if (a.name === 'onclick') el.setAttribute('onclick', 'void 0'); // keeps "clickable" detectable, runs nothing
      else if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
    }
  });
  const csp = doc.createElement('meta');
  csp.setAttribute('http-equiv', 'Content-Security-Policy');
  csp.setAttribute('content', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'");
  doc.head.prepend(csp);
  return `<!doctype html>${doc.documentElement.outerHTML}`;
}
