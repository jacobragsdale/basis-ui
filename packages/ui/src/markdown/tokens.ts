/* Narrowing guards for marked's `Token` union (which includes `Tokens.Generic`), avoiding unsafe type assertions. */

import type { Token, Tokens } from "marked";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isHeadingToken(token: Token): token is Tokens.Heading {
  return token.type === "heading" && "depth" in token && "text" in token;
}

function isParagraphToken(token: Token): token is Tokens.Paragraph {
  return token.type === "paragraph" && "text" in token;
}

function isTextToken(token: Token): token is Tokens.Text {
  return token.type === "text" && "text" in token;
}

function isCodeToken(token: Token): token is Tokens.Code {
  return token.type === "code" && "text" in token;
}

function isBlockquoteToken(token: Token): token is Tokens.Blockquote {
  return token.type === "blockquote" && "tokens" in token && Array.isArray(token.tokens);
}

function isTableToken(token: Token): token is Tokens.Table {
  return token.type === "table" && "header" in token && "rows" in token;
}

function isListToken(token: Token): token is Tokens.List {
  return token.type === "list" && "items" in token && Array.isArray(token.items);
}

function isEscapeToken(token: Token): token is Tokens.Escape {
  return token.type === "escape" && "text" in token;
}

function isStrongToken(token: Token): token is Tokens.Strong {
  return token.type === "strong" && "tokens" in token && Array.isArray(token.tokens);
}

function isEmToken(token: Token): token is Tokens.Em {
  return token.type === "em" && "tokens" in token && Array.isArray(token.tokens);
}

function isDelToken(token: Token): token is Tokens.Del {
  return token.type === "del" && "tokens" in token && Array.isArray(token.tokens);
}

function isCodespanToken(token: Token): token is Tokens.Codespan {
  return token.type === "codespan" && "text" in token;
}

function isLinkToken(token: Token): token is Tokens.Link {
  return token.type === "link" && "href" in token && "tokens" in token;
}

function isImageToken(token: Token): token is Tokens.Image {
  return token.type === "image" && "href" in token && "text" in token;
}

function childTokensOf(token: Token): readonly Token[] | undefined {
  if ("tokens" in token && Array.isArray(token.tokens)) {
    return token.tokens;
  }
  return undefined;
}

export {
  childTokensOf,
  isBlockquoteToken,
  isCodespanToken,
  isCodeToken,
  isDelToken,
  isEmToken,
  isEscapeToken,
  isHeadingToken,
  isImageToken,
  isLinkToken,
  isListToken,
  isParagraphToken,
  isRecord,
  isStrongToken,
  isTableToken,
  isTextToken,
};
