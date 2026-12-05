/* Reading a tag's attributes, as xml-scan.ts gives them, by their local names: one by one, name, `=` and quoted value,
 * comparing names where they are written rather than slicing each out. */

import { code, isSpace, skipSpace, unescapeXml } from "./xml-scan.ts";
import type { XmlTag } from "./xml-scan.ts";

/** Where a value starts when `=` and a quote follow `from`, with white space allowed around the `=`; else -1. */
function quotedAfter(attributes: string, from: number): number {
  const equals = skipSpace(attributes, from);
  if (attributes.codePointAt(equals) !== code.equals) {
    return -1;
  }
  const quote = skipSpace(attributes, equals + 1);
  const character = attributes.codePointAt(quote);
  return character === code.doubleQuote || character === code.singleQuote ? quote + 1 : -1;
}

/** Where an attribute's name ends: at white space, `=`, or the end of the text. */
function nameEnd(attributes: string, from: number): number {
  let at = from;
  while (
    at < attributes.length &&
    !isSpace(attributes.codePointAt(at)) &&
    attributes.codePointAt(at) !== code.equals
  ) {
    at += 1;
  }
  return at;
}

/** An attribute in a tag's attributes: where its name starts and ends, where its value starts, and where the next
 * attribute may start. */
interface AttributeAt {
  readonly from: number;
  readonly end: number;
  readonly start: number;
  readonly next: number;
}

/** The attribute that starts at `at`, or `undefined` when the attributes are not written as `name="value"`. */
function attributeAt(attributes: string, at: number): AttributeAt | undefined {
  const end = nameEnd(attributes, at);
  const start = quotedAfter(attributes, end);
  const close = start === -1 ? -1 : attributes.indexOf(attributes.charAt(start - 1), start);
  return close === -1
    ? undefined
    : { end, from: at, next: skipSpace(attributes, close + 1), start };
}

/** The attribute after `found`, or `undefined` past the last. */
function attributeAfter(attributes: string, found: AttributeAt): AttributeAt | undefined {
  return found.next < attributes.length ? attributeAt(attributes, found.next) : undefined;
}

/** Whether an attribute's name, with or without a prefix, is `name`, compared where it is written, as a cell's
 * attributes are read for every cell of a sheet. */
function isNamed(attributes: string, found: AttributeAt, name: string): boolean {
  const at = found.end - name.length;
  return (
    at >= found.from &&
    attributes.startsWith(name, at) &&
    (at === found.from || attributes.codePointAt(at - 1) === code.colon)
  );
}

/** An attribute's value, read. */
function valueOf(attributes: string, found: AttributeAt): string {
  const end = attributes.indexOf(attributes.charAt(found.start - 1), found.start);
  return unescapeXml(attributes.slice(found.start, end === -1 ? attributes.length : end));
}

/** An attribute's value, read, by its local name, or `undefined` when the tag has none. It reads the attributes one by
 * one, name, `=` and quoted value, so a name that appears inside another attribute's value, as in a sheet named
 * `P&L id='s2'`, is never taken for one. */
function attribute(tag: XmlTag, name: string): string | undefined {
  const { attributes } = tag;
  for (
    let found = attributeAt(attributes, skipSpace(attributes, 0));
    found !== undefined;
    found = attributeAfter(attributes, found)
  ) {
    if (isNamed(attributes, found, name)) {
      return valueOf(attributes, found);
    }
  }
  return undefined;
}

/** The values of several attributes, read, by their local names, in one pass over the tag's attributes, as a
 * sheet's cells are read; a name the tag lacks is absent. */
function attributeValues<TName extends string>(
  tag: XmlTag,
  names: readonly TName[],
): Partial<Record<TName, string>> {
  const { attributes: written } = tag;
  const read: Partial<Record<TName, string>> = {};
  for (
    let found = attributeAt(written, skipSpace(written, 0));
    found !== undefined;
    found = attributeAfter(written, found)
  ) {
    const at = found;
    const name = names.find((wanted) => isNamed(written, at, wanted));
    if (name !== undefined && read[name] === undefined) {
      read[name] = valueOf(written, found);
    }
  }
  return read;
}

export { attribute, attributeValues };
