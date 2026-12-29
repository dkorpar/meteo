// Small XML tree on top of saxes, for the small feeds (CAP, observations).
import { SaxesParser } from 'saxes';

export interface XmlNode {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

export function parseXml(xml: string): XmlNode {
  const parser = new SaxesParser({ xmlns: false });
  const root: XmlNode = { name: '#root', attrs: {}, children: [], text: '' };
  const stack: XmlNode[] = [root];

  parser.on('opentag', tag => {
    const node: XmlNode = { name: tag.name, attrs: tag.attributes as Record<string, string>, children: [], text: '' };
    stack.at(-1)?.children.push(node);
    stack.push(node);
  });
  parser.on('text', text => {
    const top = stack.at(-1);
    if (top) top.text += text;
  });
  parser.on('cdata', text => {
    const top = stack.at(-1);
    if (top) top.text += text;
  });
  parser.on('closetag', () => {
    stack.pop();
  });
  parser.write(xml).close();

  const [doc] = root.children;
  if (!doc) throw new Error('Empty XML document');
  return doc;
}

export const child = (node: XmlNode | undefined, name: string): XmlNode | undefined =>
  node?.children.find(c => c.name === name);

export const children = (node: XmlNode | undefined, name: string): XmlNode[] =>
  node?.children.filter(c => c.name === name) ?? [];

/** Trimmed text of a child element, '' when missing (DHMZ pads numbers with spaces). */
export const textOf = (node: XmlNode | undefined, name: string): string => child(node, name)?.text.trim() ?? '';

/** Number or null for DHMZ missing markers ("-", "", "**"). */
export function num(text: string): number | null {
  const value = Number.parseFloat(text.trim());
  return Number.isFinite(value) ? value : null;
}
