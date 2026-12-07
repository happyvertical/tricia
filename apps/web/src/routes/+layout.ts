export const trailingSlash = 'always';

// Static builds (TRICIA_STATIC=1) prerender every page; the node build stays
// server-rendered.
export const prerender = process.env.TRICIA_STATIC === '1';
