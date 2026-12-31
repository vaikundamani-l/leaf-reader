export function sanitizeDocument(doc) {
  const policy = doc.createElement('meta');
  policy.setAttribute('http-equiv', 'Content-Security-Policy');
  policy.setAttribute(
    'content',
    "default-src 'none'; img-src blob: data:; style-src 'unsafe-inline' blob: data:; font-src blob: data:; media-src blob: data:; connect-src 'none'; form-action 'none';"
  );
  doc.querySelectorAll('script,iframe,object,embed,form,base,meta[http-equiv]').forEach(n => n.remove());
  doc.querySelectorAll('*').forEach(n => {
    for (const a of [...n.attributes]) {
      if (/^on/i.test(a.name) || /^(javascript|vbscript):/i.test(a.value.trim())) n.removeAttribute(a.name);
    }
    if (n.tagName.toLowerCase() !== 'a') {
      for (const key of ['src', 'href', 'xlink:href']) {
        if (/^(https?:)?\/\//i.test(n.getAttribute(key) || '')) n.removeAttribute(key);
      }
    }
  });
  doc.head?.prepend(policy);
}
